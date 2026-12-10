
export function normalizeBook(rawBook) {

    // Remove the currency symbol and convert price to a number
    const price = Number(
        rawBook.price_text.replace(/[^\d.]/g, '')
    );

    return {
        ...rawBook,
        price_gbp: price
    };
}
