BEGIN;
CREATE TABLE generated_worlds (
	id VARCHAR(100) NOT NULL,
	data TEXT,
	demo INTEGER,
	PRIMARY KEY (id)
);
CREATE INDEX ix_generated_worlds_demo ON generated_worlds (demo);
ALTER TABLE generated_worlds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE generated_worlds FROM PUBLIC;
CREATE TABLE users (
	id VARCHAR(100) NOT NULL,
	name VARCHAR(40) NOT NULL,
	password TEXT NOT NULL,
	demo INTEGER,
	PRIMARY KEY (id),
	UNIQUE (name)
);
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE users FROM PUBLIC;
CREATE TABLE blocked_users (
	id VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	target VARCHAR(100) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(target) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_blocked_users_owner ON blocked_users (owner);
CREATE INDEX ix_blocked_users_target ON blocked_users (target);
ALTER TABLE blocked_users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE blocked_users FROM PUBLIC;
CREATE TABLE bookmarks (
	id VARCHAR(100) NOT NULL,
	world VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(world) REFERENCES generated_worlds (id) ON DELETE CASCADE,
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_bookmarks_owner ON bookmarks (owner);
CREATE INDEX ix_bookmarks_world ON bookmarks (world);
ALTER TABLE bookmarks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bookmarks FROM PUBLIC;
CREATE TABLE dream_fragments (
	id VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	data TEXT,
	PRIMARY KEY (id),
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_dream_fragments_owner ON dream_fragments (owner);
ALTER TABLE dream_fragments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE dream_fragments FROM PUBLIC;
CREATE TABLE dreams (
	id VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	data TEXT NOT NULL,
	visibility VARCHAR(12) NOT NULL,
	created FLOAT,
	PRIMARY KEY (id),
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_dreams_owner ON dreams (owner);
CREATE INDEX ix_dreams_visibility ON dreams (visibility);
ALTER TABLE dreams ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE dreams FROM PUBLIC;
CREATE TABLE multiplayer_rooms (
	id VARCHAR(100) NOT NULL,
	world VARCHAR(100) NOT NULL,
	active INTEGER NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(world) REFERENCES generated_worlds (id) ON DELETE CASCADE
);
CREATE INDEX ix_multiplayer_rooms_world ON multiplayer_rooms (world);
ALTER TABLE multiplayer_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE multiplayer_rooms FROM PUBLIC;
CREATE TABLE reports (
	id VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	target VARCHAR(100) NOT NULL,
	data TEXT,
	PRIMARY KEY (id),
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(target) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_reports_owner ON reports (owner);
CREATE INDEX ix_reports_target ON reports (target);
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE reports FROM PUBLIC;
CREATE TABLE sessions (
	id VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	expires FLOAT NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_sessions_owner ON sessions (owner);
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE sessions FROM PUBLIC;
CREATE TABLE spatial_messages (
	id VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	world VARCHAR(100) NOT NULL,
	room VARCHAR(100),
	data TEXT,
	PRIMARY KEY (id),
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(world) REFERENCES generated_worlds (id) ON DELETE CASCADE
);
CREATE INDEX ix_spatial_messages_owner ON spatial_messages (owner);
CREATE INDEX ix_spatial_messages_room ON spatial_messages (room);
CREATE INDEX ix_spatial_messages_world ON spatial_messages (world);
ALTER TABLE spatial_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE spatial_messages FROM PUBLIC;
CREATE TABLE world_versions (
	id VARCHAR(100) NOT NULL,
	world VARCHAR(100) NOT NULL,
	data TEXT,
	created FLOAT,
	PRIMARY KEY (id),
	FOREIGN KEY(world) REFERENCES generated_worlds (id) ON DELETE CASCADE
);
CREATE INDEX ix_world_versions_world ON world_versions (world);
ALTER TABLE world_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE world_versions FROM PUBLIC;
CREATE TABLE world_visits (
	id VARCHAR(100) NOT NULL,
	world VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	created FLOAT,
	PRIMARY KEY (id),
	FOREIGN KEY(world) REFERENCES generated_worlds (id) ON DELETE CASCADE,
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_world_visits_owner ON world_visits (owner);
CREATE INDEX ix_world_visits_world ON world_visits (world);
ALTER TABLE world_visits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE world_visits FROM PUBLIC;
CREATE TABLE cluster_members (
	id VARCHAR(100) NOT NULL,
	world VARCHAR(100) NOT NULL,
	dream VARCHAR(100) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(world) REFERENCES generated_worlds (id) ON DELETE CASCADE,
	FOREIGN KEY(dream) REFERENCES dreams (id) ON DELETE CASCADE
);
CREATE INDEX ix_cluster_members_dream ON cluster_members (dream);
CREATE INDEX ix_cluster_members_world ON cluster_members (world);
ALTER TABLE cluster_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE cluster_members FROM PUBLIC;
CREATE TABLE dream_embeddings (
	id VARCHAR(100) NOT NULL,
	data TEXT NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(id) REFERENCES dreams (id) ON DELETE CASCADE
);
ALTER TABLE dream_embeddings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE dream_embeddings FROM PUBLIC;
CREATE TABLE dream_features (
	id VARCHAR(100) NOT NULL,
	data TEXT NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(id) REFERENCES dreams (id) ON DELETE CASCADE
);
ALTER TABLE dream_features ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE dream_features FROM PUBLIC;
CREATE TABLE dream_matches (
	id VARCHAR(100) NOT NULL,
	a VARCHAR(100) NOT NULL,
	b VARCHAR(100) NOT NULL,
	world VARCHAR(100) NOT NULL,
	data TEXT,
	PRIMARY KEY (id),
	FOREIGN KEY(a) REFERENCES dreams (id) ON DELETE CASCADE,
	FOREIGN KEY(b) REFERENCES dreams (id) ON DELETE CASCADE,
	FOREIGN KEY(world) REFERENCES generated_worlds (id) ON DELETE CASCADE
);
CREATE INDEX ix_dream_matches_a ON dream_matches (a);
CREATE INDEX ix_dream_matches_b ON dream_matches (b);
CREATE INDEX ix_dream_matches_world ON dream_matches (world);
ALTER TABLE dream_matches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE dream_matches FROM PUBLIC;
CREATE TABLE privacy_consents (
	id VARCHAR(100) NOT NULL,
	dream VARCHAR(100) NOT NULL,
	choice VARCHAR(12),
	at FLOAT,
	PRIMARY KEY (id),
	FOREIGN KEY(dream) REFERENCES dreams (id) ON DELETE CASCADE
);
CREATE INDEX ix_privacy_consents_dream ON privacy_consents (dream);
ALTER TABLE privacy_consents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE privacy_consents FROM PUBLIC;
CREATE TABLE experiment_responses (
	id VARCHAR(100) NOT NULL,
	match VARCHAR(100) NOT NULL,
	owner VARCHAR(100) NOT NULL,
	data TEXT,
	PRIMARY KEY (id),
	UNIQUE (match, owner),
	FOREIGN KEY(match) REFERENCES dream_matches (id) ON DELETE CASCADE,
	FOREIGN KEY(owner) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_experiment_responses_match ON experiment_responses (match);
CREATE INDEX ix_experiment_responses_owner ON experiment_responses (owner);
ALTER TABLE experiment_responses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE experiment_responses FROM PUBLIC;
COMMIT;
