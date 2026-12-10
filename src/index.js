
import fs from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';

const BASE_URL = 'https://books.toscrape.com/';
const CACHE_DIR = path.join(process.cwd(), 'cache');
const BOOK_CACHE_DIR = path.join(CACHE_DIR, 'books');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

let lastRequestTime = 0;

// Fetch HTML or reuse cached HTML
async function fetchPage(url, cachePath) {

    try {
        const cachedHTML = await fs.readFile(cachePath, 'utf-8');

        console.log(`CACHE HIT: ${path.basename(cachePath)}`);
        return {
            html: cachedHTML,
            fetchedAt: null
        };

    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }

    // Maintain at least 500ms between real requests
    if (lastRequestTime !== 0) {
        const elapsed = Date.now() - lastRequestTime;

        if (elapsed < 500) {
            await sleep(500 - elapsed);
        }
    }

    console.log(`FETCH: ${url}`);

    const response = await fetch(url, {
        headers: {
            'User-Agent':
                'FlyRankInternship-A9/1.0 (+https://github.com/sathvik333m/polite-scraper)'
        },
        signal: AbortSignal.timeout(10000)
    });

    lastRequestTime = Date.now();

    if (response.status !== 200) {
        throw new Error(`HTTP Error: ${response.status} - ${url}`);
    }

    const html = await response.text();
    const fetchedAt = new Date().toISOString();

    await fs.mkdir(path.dirname(cachePath), { recursive: true });
    await fs.writeFile(cachePath, html, 'utf-8');

    console.log(`SAVED: ${path.basename(cachePath)}`);
    console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

    return { html, fetchedAt };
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
    const rawRecords = [];

    for (let i = 0; i < uniqueBooks.length; i++) {

        const book = uniqueBooks[i];

        const cachePath = path.join(
            BOOK_CACHE_DIR,
            `book-${i + 1}.html`
        );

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

        console.log(`Extracted book ${i + 1}/${uniqueBooks.length}: ${record.title}`);
    }

    // Stage 3 checkpoint
    console.log('\n--- Stage 3 Summary ---');
    console.log(`detail_pages=${rawRecords.length}`);

    console.log('\n--- Sample Raw Record ---');
    console.log(JSON.stringify(rawRecords[0], null, 2));
}

scrapeBooks().catch(error => {
    console.error('Scraping failed:', error.message);
    process.exitCode = 1;
});
