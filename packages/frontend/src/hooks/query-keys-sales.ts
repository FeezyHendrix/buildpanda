// Leads, the organization profile, take-offs and proposals keep their keys here.
export const leadKeys = {
  all: ["leads"] as const,
  list: (filters?: { status?: string }) =>
    filters
      ? ([...leadKeys.all, "list", filters] as const)
      : ([...leadKeys.all, "list"] as const),
};

export const orgProfileKeys = {
  all: ["org-profile"] as const,
  detail: () => [...orgProfileKeys.all, "detail"] as const,
};

export const takeoffKeys = {
  all: ["takeoffs"] as const,
  list: () => [...takeoffKeys.all, "list"] as const,
  folder: (id: string) => [...takeoffKeys.all, "folder", id] as const,
  documents: (id: string) => [...takeoffKeys.all, "documents", id] as const,
  document: (id: string, documentId: string) => [...takeoffKeys.documents(id), documentId] as const,
};

export const proposalKeys = {
  all: ["proposals"] as const,
  list: (filters?: { status?: string; view?: string; q?: string; limit?: number; offset?: number }) =>
    filters
      ? ([...proposalKeys.all, "list", filters] as const)
      : ([...proposalKeys.all, "list"] as const),
  detail: (id: string) => [...proposalKeys.all, "detail", id] as const,
  basis: (id: string) => [...proposalKeys.detail(id), "basis"] as const,
  attention: (id: string) => [...proposalKeys.detail(id), "attention"] as const,
  comments: (id: string) => [...proposalKeys.detail(id), "comments"] as const,
  plans: (id: string) => [...proposalKeys.detail(id), "plans"] as const,
  boq: (id: string) => [...proposalKeys.detail(id), "boq"] as const,
  takeoffs: (id: string) => [...proposalKeys.detail(id), "automated-takeoff"] as const,
  publicView: (token: string) => [...proposalKeys.all, "public", token] as const,
  convertPreview: (id: string) => [...proposalKeys.detail(id), "convert-preview"] as const,
};
