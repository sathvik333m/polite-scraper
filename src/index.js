import { normalizeBook } from './normalizer.js';
import { bookSchema } from './schema.js';

import fs from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';

const BASE_URL = 'https://books.toscrape.com/';
const CACHE_DIR = path.join(process.cwd(), 'cache');
const BOOK_CACHE_DIR = path.join(CACHE_DIR, 'books');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let lastRequestTime = 0;


const runStartedAt = new Date();

let pagesFetched = 0;
let cacheHits = 0;

const failedPages = [];

// Fetch HTML or reuse cached HTML

// Fetch HTML, reuse cache, and retry temporary failures
async function fetchPage(url, cachePath) {

    // First, check whether the page is already cached
    try {
        const cachedHTML = await fs.readFile(cachePath, 'utf-8');
        const stats = await fs.stat(cachePath);

        cacheHits++;

        console.log(`CACHE HIT: ${path.basename(cachePath)}`);

        return {
            html: cachedHTML,
            fetchedAt: stats.mtime.toISOString()
        };

    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }

    // Allow at most two attempts
    for (let attempt = 1; attempt <= 2; attempt++) {

        try {
            // Maintain at least 500ms between real requests
            if (lastRequestTime !== 0) {
                const elapsed = Date.now() - lastRequestTime;

                if (elapsed < 500) {
                    await sleep(500 - elapsed);
                }
            }

            console.log(`FETCH: ${url} (attempt ${attempt})`);

            lastRequestTime = Date.now();

            const response = await fetch(url, {
                headers: {
                    'User-Agent':
                        'FlyRankInternship-A9/1.0 (+https://github.com/sathvik333m/polite-scraper)'
                },
                signal: AbortSignal.timeout(10000)
            });

            if (response.status !== 200) {
                const error = new Error(
                    `HTTP Error: ${response.status} - ${url}`
                );

                error.status = response.status;
                throw error;
            }

            const html = await response.text();
            const fetchedAt = new Date().toISOString();

            await fs.mkdir(path.dirname(cachePath), {
                recursive: true
            });

            await fs.writeFile(cachePath, html, 'utf-8');

            pagesFetched++;

            console.log(`SAVED: ${path.basename(cachePath)}`);
            console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

            return { html, fetchedAt };

        } catch (error) {

            const isTimeout =
                error.name === 'TimeoutError' ||
                error.name === 'AbortError';

            const isServerError =
                error.status >= 500 && error.status <= 599;

            const shouldRetry = isTimeout || isServerError;

            if (attempt === 1 && shouldRetry) {
                console.log(`Temporary failure. Retrying: ${url}`);
                continue;
            }

            throw error;
        }
    }
}


// Extract book links from catalogue HTML
function extractBookLinks(html, pageURL) {
    const $ = cheerio.load(html);
    const bookURLs = [];

    $('article.product_pod h3 a').each((index, element) => {
        const href = $(element).attr('href');

        if (href) {
            bookURLs.push(new URL(href, pageURL).href);
        }
    });

    return bookURLs;
}

// Find the next catalogue page
function findNextPage(html, currentURL) {
    const $ = cheerio.load(html);
    const nextHref = $('li.next a').attr('href');

    return nextHref ? new URL(nextHref, currentURL).href : null;
}

// Extract details from an individual book page
function extractBookDetails(html, productURL, sourcePage, fetchedAt) {
    const $ = cheerio.load(html);

    const title = $('div.product_main h1').text().trim();

    const priceText = $('p.price_color').first().text().trim();

    const availabilityText = $('p.instock.availability')
        .text()
        .replace(/\s+/g, ' ')
        .trim();

    const ratingText = $('p.star-rating')
        .attr('class')
        ?.split(/\s+/)
        .find(value =>
            ['One', 'Two', 'Three', 'Four', 'Five'].includes(value)
        ) ?? null;

    const description = $('#product_description')
        .next('p')
        .text()
        .trim() || null;

    return {
        title,
        product_url: productURL,
        price_text: priceText,
        availability_text: availabilityText,
        rating_text: ratingText,
        description,
        source_page: sourcePage,
        fetched_at: fetchedAt
    };
}

// Main scraper
async function scrapeBooks() {

    let currentURL = BASE_URL;

    const discoveredBooks = [];

    // Discover books from exactly 3 catalogue pages
    for (let pageNumber = 1; pageNumber <= 3; pageNumber++) {

        const cachePath = path.join(
            CACHE_DIR,
            `catalogue-page-${pageNumber}.html`
        );

        const { html } = await fetchPage(currentURL, cachePath);

        const bookURLs = extractBookLinks(html, currentURL);

        bookURLs.forEach(url => {
            discoveredBooks.push({
                productURL: url,
                sourcePage: currentURL
            });
        });

        console.log(
            `Catalogue page ${pageNumber}: ${bookURLs.length} books`
        );

        if (pageNumber < 3) {
            const nextURL = findNextPage(html, currentURL);

            if (!nextURL) {
                throw new Error(`Next link missing on page ${pageNumber}`);
            }

            currentURL = nextURL;
        }
    }

    // Remove duplicate book URLs
    const uniqueBooks = [
        ...new Map(
            discoveredBooks.map(book => [book.productURL, book])
        ).values()
    ];
    
   

    console.log(`\nUnique books discovered: ${uniqueBooks.length}`);

    // Visit every book detail page

    // Visit every book detail page
    const rawRecords = [];

    for (let i = 0; i < uniqueBooks.length; i++) {

        const book = uniqueBooks[i];

        const cachePath = path.join(
            BOOK_CACHE_DIR,
            `book-${i + 1}.html`
        );

        try {
            const { html, fetchedAt } = await fetchPage(
                book.productURL,
                cachePath
            );

            const record = extractBookDetails(
                html,
                book.productURL,
                book.sourcePage,
                fetchedAt
            );

            rawRecords.push(record);

            console.log(
                `Extracted book ${i + 1}/${uniqueBooks.length}: ${record.title}`
            );

        } catch (error) {

            console.error(`FAILED: ${book.productURL}`);
            console.error(`Reason: ${error.message}`);

            failedPages.push({
                url: book.productURL,
                reason: error.message
            });

            // Continue with the next book
            continue;
        }
    }

    // Stage 4: Normalize and validate records

    const validRecords = [];
    const invalidRecords = [];
    const seenURLs = new Set();

    for (const rawBook of rawRecords) {

        try {
            // Normalize raw data
            const normalizedBook = normalizeBook(rawBook);

            // Check for duplicate product URLs
            if (seenURLs.has(normalizedBook.product_url)) {
                throw new Error('Duplicate product URL');
            }

            // Validate against Zod schema
            const validatedBook = bookSchema.parse(normalizedBook);

            seenURLs.add(validatedBook.product_url);
            validRecords.push(validatedBook);

        } catch (error) {

            invalidRecords.push({
                record: rawBook,
                reason: error.message
            });
        }
    }

    // Save validated records
    const OUTPUT_DIR = path.join(process.cwd(), 'output');

    await fs.mkdir(OUTPUT_DIR, { recursive: true });

    await fs.writeFile(
        path.join(OUTPUT_DIR, 'books.json'),
        JSON.stringify(validRecords, null, 2)
    );

    // Save invalid records separately
    await fs.writeFile(
        path.join(OUTPUT_DIR, 'errors.json'),
        JSON.stringify(invalidRecords, null, 2)
    );

    // Generate Stage 5 run report
    const runFinishedAt = new Date();

    const runReport = {
        started_at: runStartedAt.toISOString(),
        finished_at: runFinishedAt.toISOString(),

        duration_seconds:
            (runFinishedAt - runStartedAt) / 1000,

        pages_fetched: pagesFetched,
        cache_hits: cacheHits,

        valid_records: validRecords.length,
        invalid_records: invalidRecords.length,

        failed_pages: failedPages
    };

    await fs.writeFile(
        path.join(OUTPUT_DIR, 'run-report.json'),
        JSON.stringify(runReport, null, 2)
    );

    console.log('\n--- Stage 5 Run Report ---');
    console.log(JSON.stringify(runReport, null, 2));


    console.log('\n--- Stage 4 Summary ---');
    console.log(`raw_records=${rawRecords.length}`);
    console.log(`valid_records=${validRecords.length}`);
    console.log(`invalid_records=${invalidRecords.length}`);

    console.log('\n--- Sample Normalized Record ---');
    console.log(JSON.stringify(validRecords[0], null, 2));

}

scrapeBooks().catch(error => {
    console.error('Scraping failed:', error.message);
    process.exitCode = 1;
});
