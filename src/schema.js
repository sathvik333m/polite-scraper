
import { z } from 'zod';

export const bookSchema = z.object({
    title: z.string().min(1),

    product_url: z.string().url().refine(
        url => url.startsWith('https://'),
        'Product URL must use HTTPS'
    ),

    price_text: z.string().min(1),

    price_gbp: z.number().finite().nonnegative(),

    availability_text: z.string().min(1),

    rating_text: z.enum([
        'One',
        'Two',
        'Three',
        'Four',
        'Five'
    ]).nullable(),

    description: z.string().nullable(),

    source_page: z.string().url(),

    fetched_at: z.string().datetime()
});
