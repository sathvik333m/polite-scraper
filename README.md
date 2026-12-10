# Polite Scraper

A polite, fault-tolerant web scraper built with Node.js that extracts book information from the [Books to Scrape](https://books.toscrape.com/) website.

The scraper collects books from the first three catalogue pages, visits individual book pages, extracts relevant information, normalizes and validates the data, and stores the results as JSON files.

## Features

- Scrapes the first 3 catalogue pages.
- Discovers and visits all 60 book detail pages.
- Extracts book information using Cheerio.
- Converts relative URLs into absolute URLs.
- Caches downloaded HTML to avoid unnecessary requests.
- Maintains a minimum 500ms delay between real HTTP requests.
- Uses a custom User-Agent and request timeout.
- Normalizes prices into numeric GBP values.
- Validates records using Zod.
- Detects duplicate product URLs.
- Retries temporary failures such as timeouts and HTTP 5xx responses once.
- Skips failed pages without stopping the entire scraping process.
- Generates a run report containing execution statistics.

## Tech Stack

- **Node.js** – JavaScript runtime.
- **Fetch API** – HTTP requests.
- **Cheerio** – HTML parsing and data extraction.
- **Zod** – Data validation.
- **Node.js File System API** – Caching and JSON file storage.

## Project Structure

```text
polite-scraper/
│
├── src/
│   ├── index.js
│   ├── normalizer.js
│   └── schema.js
│
├── cache/
│   ├── catalogue-page-1.html
│   └── books/
│
├── output/
│   ├── books.json
│   ├── errors.json
│   └── run-report.json
│
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

## Installation

### Prerequisites

- Node.js 20 or later
- npm
- Git

### 1. Clone the repository

```bash
git clone https://github.com/sathvik333m/polite-scraper.git
cd polite-scraper
```

### 2. Install dependencies

```bash
npm install
```

### 3. Run the scraper

```bash
npm start
```

The scraper automatically creates the required cache and output directories when needed.

## Data Extraction

The scraper visits the first three catalogue pages and extracts information from each individual book page.

The following fields are collected:

| Field | Description |
|---|---|
| `title` | Book title |
| `product_url` | Absolute URL of the book |
| `price_text` | Original displayed price |
| `availability_text` | Availability information |
| `rating_text` | Book rating (One to Five) |
| `description` | Book description, or null if unavailable |
| `source_page` | Catalogue page where the book was discovered |
| `fetched_at` | Timestamp associated with the fetched or cached HTML |

## Data Normalization and Validation

The extracted price is converted from its original text representation into a numeric GBP value.

For example:

```json
{
  "price_text": "£51.77",
  "price_gbp": 51.77
}
```

Zod is used to validate the normalized records.

Validation checks include:

- Required title and URL fields.
- Valid product and source URLs.
- Numeric, finite, non-negative prices.
- Valid rating values.
- Valid timestamp format.
- Nullable book descriptions.

Duplicate product URLs are also rejected.

## Caching Strategy

Downloaded HTML pages are stored locally:

- Catalogue pages are stored in `cache/`.
- Individual book pages are stored in `cache/books/`.

On subsequent runs, the scraper reuses cached HTML instead of downloading the same pages again.

This reduces unnecessary network requests and makes development and testing faster.

Cache files are excluded from Git using `.gitignore`.

## Error Handling

The scraper handles failures at the individual page level.

| Failure | Handling |
|---|---|
| Request timeout | Retry once |
| HTTP 5xx | Retry once |
| HTTP 403 | Do not retry |
| HTTP 404 | Do not retry |
| Failed book page | Record the failure and continue |

A failed page does not prevent the scraper from processing the remaining books.

## Output Files

The scraper generates three JSON files inside `output/`.

### books.json

Contains successfully normalized and validated book records.

### errors.json

Contains records rejected during validation, along with the reason for rejection.

### run-report.json

Contains execution statistics, including:

- Start and finish timestamps.
- Total execution duration.
- Successful HTTP requests.
- Cache hits.
- Valid and invalid record counts.
- Failed page URLs and error reasons.

## Ethical Scraping

This project is limited to the public practice website [Books to Scrape](https://books.toscrape.com/), which is designed for web scraping practice.

The scraper uses a descriptive User-Agent, request timeouts, local caching, and a minimum delay between real HTTP requests.

The site's `robots.txt` endpoint returned HTTP 404 when checked during development. This was not treated as permission to scrape other websites.

**I will not reuse this code on another site without checking its rules and terms first.**

## Project Scope

- Target: Books to Scrape.
- Catalogue pages: First 3 pages.
- Expected books: 60.
- Output format: JSON.
- Scraping language: JavaScript.
- Execution environment: Node.js 20+.

## License

This project was developed as part of the FlyRank internship assignment for educational and learning purposes.