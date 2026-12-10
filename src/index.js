
import fs from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';

const BASE_URL = 'https://books.toscrape.com/';

const CACHE_DIR = path.join(process.cwd(), 'cache');

const sleep = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

let lastRequestTime = 0;

// Fetch HTML or read it from cache
async function fetchPage(url, cacheFile) {
    const cachePath = path.join(CACHE_DIR, cacheFile);

    // Check cache first
    try {
        const cachedHTML = await fs.readFile(cachePath, 'utf-8');

        console.log(`CACHE HIT: ${cacheFile}`);
        return cachedHTML;

    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
    }

    // Enforce at least 500ms between real requests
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

    await fs.mkdir(CACHE_DIR, { recursive: true });
    await fs.writeFile(cachePath, html, 'utf-8');

    console.log(`SAVED: ${cacheFile}`);
    console.log(`Response size: ${Buffer.byteLength(html)} bytes`);

    return html;
}

// Extract book URLs from a catalogue page
function extractBookLinks(html, pageURL) {
    const $ = cheerio.load(html);
    const bookURLs = [];

    $('article.product_pod h3 a').each((index, element) => {
        const href = $(element).attr('href');

        if (href) {
            const absoluteURL = new URL(href, pageURL).href;
            bookURLs.push(absoluteURL);
        }
    });

    return bookURLs;
}

// Find the next catalogue page
function findNextPage(html, currentURL) {
    const $ = cheerio.load(html);

    const nextHref = $('li.next a').attr('href');

    if (!nextHref) {
        return null;
    }

    return new URL(nextHref, currentURL).href;
}

// Main scraper
async function discoverCatalogue() {
    let currentURL = BASE_URL;

    const allBookURLs = new Set();

    for (let pageNumber = 1; pageNumber <= 3; pageNumber++) {

        const cacheFile = `catalogue-page-${pageNumber}.html`;

        const html = await fetchPage(currentURL, cacheFile);

        const bookURLs = extractBookLinks(html, currentURL);

        bookURLs.forEach(url => allBookURLs.add(url));

        console.log(`Page ${pageNumber}: ${bookURLs.length} books`);

        if (pageNumber < 3) {
            const nextURL = findNextPage(html, currentURL);

            if (!nextURL) {
                throw new Error(`Next page link missing on page ${pageNumber}`);
            }

            currentURL = nextURL;
        }
    }

    console.log('\n--- Catalogue Summary ---');
    console.log('catalogue_pages=3');
    console.log(`discovered=${[...allBookURLs].length}`);
    console.log(`unique_urls=${allBookURLs.size}`);
}

discoverCatalogue().catch(error => {
    console.error('Scraping failed:', error.message);
    process.exitCode = 1;
});
