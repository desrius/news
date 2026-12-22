UPDATE items SET url_hash = category || ':' || url_hash;
UPDATE sources SET etag = NULL, last_modified = NULL;
