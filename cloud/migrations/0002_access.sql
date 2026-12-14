CREATE TABLE space_members (
  space TEXT NOT NULL REFERENCES spaces(id),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('owner','admin','architect','editor','reviewer','reader','guest')),
  PRIMARY KEY(space,email)
);
INSERT INTO space_members SELECT space,email,role FROM members;
DROP TABLE members;
ALTER TABLE space_members RENAME TO members;
CREATE INDEX by_email ON members(email);
CREATE TABLE teams (
  id TEXT PRIMARY KEY, space TEXT NOT NULL REFERENCES spaces(id),
  name TEXT NOT NULL, UNIQUE(space,name), UNIQUE(space,id)
);
CREATE TABLE participants (
  space TEXT NOT NULL, team TEXT NOT NULL, email TEXT NOT NULL,
  PRIMARY KEY(space,team,email),
  FOREIGN KEY(space,team) REFERENCES teams(space,id) ON DELETE CASCADE,
  FOREIGN KEY(space,email) REFERENCES members(space,email) ON DELETE CASCADE
);
CREATE TABLE permissions (
  space TEXT NOT NULL, project TEXT NOT NULL REFERENCES projects(id),
  folder TEXT NOT NULL DEFAULT '', principal TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('architect','editor','reviewer','reader','guest')),
  PRIMARY KEY(space,project,folder,principal)
);
CREATE TABLE requests (
  space TEXT NOT NULL REFERENCES spaces(id), email TEXT NOT NULL, created INTEGER NOT NULL,
  PRIMARY KEY(space,email)
);
CREATE TABLE audit (
  id INTEGER PRIMARY KEY, space TEXT NOT NULL, actor TEXT NOT NULL,
  action TEXT NOT NULL, detail TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE INDEX audit_space ON audit(space,id DESC);
CREATE VIEW assigned AS
  SELECT space,project,folder,principal AS email,role,1 AS direct FROM permissions WHERE instr(principal,'@')>0
  UNION ALL
  SELECT p.space,p.project,p.folder,t.email,p.role,0 AS direct FROM permissions p
  JOIN participants t ON t.team=p.principal AND p.space=t.space;
