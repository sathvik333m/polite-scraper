
import fs from 'node:fs/promises';
import path from 'node:path';

const PAGE_URL = 'https://books.toscrape.com/';

const CACHE_DIR = path.join(process.cwd(), 'cache');
const CACHE_FILE = path.join(CACHE_DIR, 'catalogue-page-1.html');

async function fetchCataloguePage() {
    try {
        // 1. Check whether cached HTML already exists
        try {
            const cachedHTML = await fs.readFile(CACHE_FILE, 'utf-8');

            console.log('CACHE HIT');
            console.log(`Response size: ${Buffer.byteLength(cachedHTML)} bytes`);

            return cachedHTML;
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        }

        // 2. Create cache directory if it doesn't exist
        await fs.mkdir(CACHE_DIR, { recursive: true });

        // 3. Make HTTP request
        console.log('FETCH');

        const response = await fetch(PAGE_URL, {
            headers: {
                'User-Agent':
                    'FlyRankInternship-A9/1.0 (+https://github.com/sathvik333m/polite-scraper)'
            },
            signal: AbortSignal.timeout(10000)
        });

        // 4. Check HTTP status
        if (response.status !== 200) {
            throw new Error(`HTTP Error: ${response.status}`);
        }

        // 5. Read HTML response
        const html = await response.text();

        // 6. Save HTML to cache
        await fs.writeFile(CACHE_FILE, html, 'utf-8');

        console.log(`Response size: ${Buffer.byteLength(html)} bytes`);
        console.log(`Saved to: ${CACHE_FILE}`);

        return html;

    } catch (error) {
        console.error('Scraping failed:', error.message);
        process.exitCode = 1;
    }
}

fetchCataloguePage();
