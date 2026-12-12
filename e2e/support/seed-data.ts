export const E2E_USER = {
  id: "e2e-user",
  email: "e2e-user@keyatlas.test",
  password: "REDACTED",
  username: "e2e-user",
  name: "E2E User",
};

export const E2E_ADMIN = {
  id: "e2e-admin",
  email: "e2e-admin@keyatlas.test",
  username: "e2e-admin",
  name: "E2E Admin",
};

export const E2E_IMPORTER_USER_ID = "e2e-geekhack-importer";

export const E2E_PROJECTS = {
  aurora: {
    id: "e2e-project-aurora",
    slug: "e2e-gmk-aurora",
    title: "GMK E2E Aurora",
    category: "KEYCAPS",
    status: "GROUP_BUY",
    featured: true,
    description:
      "<p>GMK E2E Aurora is a doubleshot ABS keycap set with a deep teal base and polar green legends.</p>",
    tags: ["gmk", "e2e"],
  },
  nebula: {
    id: "e2e-project-nebula",
    slug: "e2e-nebula-65",
    title: "E2E Nebula 65",
    category: "KEYBOARDS",
    status: "INTEREST_CHECK",
    featured: false,
    description:
      "<p>E2E Nebula 65 is a gasket mounted 65% aluminium keyboard with a brass weight and hotswap PCB.</p>",
    tags: ["65%", "e2e"],
  },
  lighthouse: {
    id: "e2e-project-lighthouse",
    slug: "e2e-sa-lighthouse",
    title: "SA E2E Lighthouse",
    category: "KEYCAPS",
    status: "IN_STOCK",
    featured: false,
    description: "<p>SA E2E Lighthouse is a sculpted SA profile set inspired by coastal lighthouses.</p>",
    tags: ["sa", "e2e"],
  },
  // Already linked to Geekhack topic 127124; the importer must not duplicate it.
  smrt: {
    id: "e2e-project-dcs-smrt-r2",
    slug: "e2e-dcs-smrt-r2",
    title: "DCS SMRT R2",
    category: "KEYCAPS",
    status: "GROUP_BUY",
    featured: false,
    description: "<p>DCS SMRT R2 is an add-on kit for the Doo keyboard, seeded with an existing Geekhack link.</p>",
    tags: ["dcs", "e2e"],
    geekhackTopicId: "127124",
  },
} as const;

export const E2E_SEARCH_QUERY = "Aurora";
