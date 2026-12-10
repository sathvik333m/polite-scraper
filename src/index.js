import * as cheerio from 'cheerio';
import { z } from 'zod';

console.log("Polite Scraper initialized!");
console.log("Cheerio:", typeof cheerio.load);
console.log("Zod:", typeof z.object);