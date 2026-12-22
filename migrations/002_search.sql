-- Optional candidate search index for anonymous/public concept vectors only.
BEGIN;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE search_vectors (
    dream varchar(100) PRIMARY KEY REFERENCES dreams(id) ON DELETE CASCADE,
    features vector(384) NOT NULL
);
ALTER TABLE search_vectors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE search_vectors FROM PUBLIC;
CREATE INDEX similarity_hnsw ON search_vectors USING hnsw (features vector_cosine_ops);
CREATE FUNCTION remove_ineligible() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.visibility = 'private' THEN DELETE FROM search_vectors WHERE dream = NEW.id; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER withdraw_search AFTER UPDATE ON dreams FOR EACH ROW EXECUTE FUNCTION remove_ineligible();
COMMIT;
