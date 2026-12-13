CREATE TABLE users (
  subject TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);
CREATE TABLE sessions (
  digest TEXT PRIMARY KEY,
  subject TEXT NOT NULL REFERENCES users(subject),
  expires INTEGER NOT NULL
);
CREATE INDEX session_expiration ON sessions(expires);
CREATE TABLE spaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);
CREATE TABLE members (
  space TEXT NOT NULL REFERENCES spaces(id),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('owner','editor')),
  PRIMARY KEY(space,email)
);
CREATE INDEX by_email ON members(email);
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  space TEXT NOT NULL REFERENCES spaces(id),
  name TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX by_space ON projects(space);
