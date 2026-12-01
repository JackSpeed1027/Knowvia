CREATE TABLE folder (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspace (id),
    parent_id uuid,
    name varchar(120) NOT NULL,
    UNIQUE (workspace_id, id),
    UNIQUE NULLS NOT DISTINCT (workspace_id, parent_id, name),
    FOREIGN KEY (workspace_id, parent_id) REFERENCES folder (workspace_id, id)
);

CREATE TABLE tag (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspace (id),
    name varchar(120) NOT NULL,
    normalized_name text NOT NULL,
    UNIQUE (workspace_id, id),
    UNIQUE (workspace_id, normalized_name)
);

CREATE TABLE resource (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspace (id),
    url text NOT NULL,
    normalized_url text NOT NULL,
    url_hash char(64) NOT NULL,
    title varchar(300) NOT NULL,
    organization_status text NOT NULL DEFAULT 'pending'
        CHECK (organization_status IN ('pending', 'organized')),
    version bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (workspace_id, id),
    UNIQUE (workspace_id, url_hash)
);

-- 复合外键让跨空间关联即使绕过应用层校验也无法落库。
CREATE TABLE resource_folder (
    workspace_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    folder_id uuid NOT NULL,
    PRIMARY KEY (workspace_id, resource_id, folder_id),
    FOREIGN KEY (workspace_id, resource_id) REFERENCES resource (workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, folder_id) REFERENCES folder (workspace_id, id)
);
CREATE INDEX resource_folder_lookup ON resource_folder (workspace_id, folder_id, resource_id);

CREATE TABLE resource_tag (
    workspace_id uuid NOT NULL,
    resource_id uuid NOT NULL,
    tag_id uuid NOT NULL,
    PRIMARY KEY (workspace_id, resource_id, tag_id),
    FOREIGN KEY (workspace_id, resource_id) REFERENCES resource (workspace_id, id) ON DELETE CASCADE,
    FOREIGN KEY (workspace_id, tag_id) REFERENCES tag (workspace_id, id)
);
CREATE INDEX resource_tag_lookup ON resource_tag (workspace_id, tag_id, resource_id);
