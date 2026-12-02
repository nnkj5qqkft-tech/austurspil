-- Edit-distance matching for short names (usernames, titles) where trigram similarity is weak.
create extension if not exists fuzzystrmatch;
