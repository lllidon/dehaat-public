# Product catalog and commercial offers

Core owns product identity and descriptive metadata only. It does not own prices, sellable quantities, reservations or inventory balances. Those belong to producer/business applications and their offer/inventory bounded contexts.

A product may be offered by multiple producers/businesses. Integrations reference immutable Core `products._id` (and optionally SKU), not duplicated product masters. Price and inventory APIs remain separately permissioned and versioned.

Product master stores SKU, barcode, slug, name/title, category, brand, descriptions, primary image, gallery, tags, units, publication state, physical/shipping metadata and typed descriptive attributes. No price or stock fields are added. Images are storage references/URLs.

Administrators define `category_attribute_definitions` per category: stable key, label, type, select options, required, filterable, variant-axis, unit and validation metadata. Product writes validate attribute keys, duplicate keys, required values and select options. Types include text, number, boolean, select, multiselect and range.

Legacy customer address fields remain for compatibility; new address-book writes belong in `addresses`. Existing products remain compatible because SEO/title/image-alt fields are optional.
