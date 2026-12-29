import { concepts, services } from "./agency";

export type ManagedService = {
  title: string;
  short: string;
  description: string;
  deliverables: string[];
};

export type ManagedConcept = {
  id: string;
  title: string;
  category: string;
  label: string;
  type: string;
  className: string;
  tagline: string;
  description: string;
  deliverables: string[];
  service: string;
  mediaUrl: string;
  mediaKind: "image" | "video";
};

export type SiteContent = {
  heroLines: string[];
  heroImageUrl: string;
  studioLead: string;
  studioParagraphs: string[];
  services: ManagedService[];
  concepts: ManagedConcept[];
};

export const DEFAULT_SITE_CONTENT: SiteContent = {
  heroLines: [
    "Brand ideas. Films that move.",
    "Creators who connect.",
    "Made to be remembered.",
  ],
  heroImageUrl: "",
  studioLead: "Strategy meets instinct.\nIdeas meet real life.",
  studioParagraphs: [
    "We’re IntellRecurso Creative. A creative partner for brands ready to find their voice, build their world, and connect with people.",
    "From OVCs, TVCs and AVCs to influencer partnerships, we bring design, film production, storytelling, and technology together. From the first idea to the final frame and the social feed, we’re in it with you.",
  ],
  services: services.map((service) => ({
    title: service.title,
    short: service.short,
    description: service.description,
    deliverables: [...service.deliverables],
  })),
  concepts: concepts.map((concept) => ({
    ...concept,
    deliverables: [...concept.deliverables],
    mediaUrl: "",
    mediaKind: "image",
  })),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, name: string, limit: number): string {
  if (typeof value !== "string" || value.trim().length > limit) {
    throw new Error(`Invalid ${name}.`);
  }
  return value.trim();
}

function textList(value: unknown, name: string, maxItems: number, maxLength: number): string[] {
  if (
    !Array.isArray(value) ||
    value.length > maxItems ||
    value.some((item) => typeof item !== "string" || item.trim().length > maxLength)
  ) {
    throw new Error(`Invalid ${name}.`);
  }
  return value.map((item) => item.trim()).filter(Boolean);
}

export function parseSiteContent(value: unknown): SiteContent {
  if (!isRecord(value)) throw new Error("Invalid site content.");

  const heroLines = textList(value.heroLines, "hero copy", 4, 160);
  const heroImageUrl = text(value.heroImageUrl, "hero image URL", 200);
  if (
    heroImageUrl &&
    !/^\/media\/uploads\/[a-f0-9-]+\.(?:jpg|jpeg|png|webp|avif)$/i.test(heroImageUrl)
  ) {
    throw new Error("The hero image must be uploaded through this admin panel.");
  }
  const studioParagraphs = textList(value.studioParagraphs, "studio copy", 5, 1200);
  if (heroLines.length === 0) {
    throw new Error("Invalid site content.");
  }
  if (!Array.isArray(value.services) || value.services.length > 30) {
    throw new Error("Invalid services.");
  }
  if (!Array.isArray(value.concepts) || value.concepts.length > 40) {
    throw new Error("Invalid portfolio projects.");
  }

  const parsedServices = value.services.map((item): ManagedService => {
    if (!isRecord(item)) throw new Error("Invalid service.");
    const deliverables = textList(item.deliverables, "service deliverables", 12, 240);
    const title = text(item.title, "service title", 120);
    if (!title) throw new Error("Service titles cannot be empty.");
    return {
      title,
      short: text(item.short, "service summary", 300),
      description: text(item.description, "service description", 2400),
      deliverables,
    };
  });
  if (parsedServices.length === 0) throw new Error("Keep at least one service on the website.");

  const parsedConcepts = value.concepts.map((item): ManagedConcept => {
    if (!isRecord(item)) throw new Error("Invalid portfolio project.");
    const id = text(item.id, "project ID", 40);
    const mediaUrl = text(item.mediaUrl ?? "", "media URL", 200);
    const mediaKind = item.mediaKind;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error("Invalid project ID.");
    if (
      mediaUrl &&
      !/^\/media\/uploads\/[a-f0-9-]+\.(?:jpg|jpeg|png|webp|avif|mp4|webm|mov)$/i.test(mediaUrl)
    ) {
      throw new Error("Project media must be uploaded through this admin panel.");
    }
    if (mediaKind !== "image" && mediaKind !== "video") {
      throw new Error("Invalid project media type.");
    }
    if (
      mediaUrl &&
      mediaKind !== (/\.(?:mp4|webm|mov)$/i.test(mediaUrl) ? "video" : "image")
    ) {
      throw new Error("The project media type does not match the uploaded file.");
    }
    const title = text(item.title, "project title", 160);
    const category = text(item.category, "project category", 100);
    if (!title || !category) throw new Error("Project titles and categories cannot be empty.");
    return {
      id,
      title,
      category,
      label: text(item.label, "project label", 100),
      type: text(item.type, "project type", 160),
      className: text(item.className, "project style", 60),
      tagline: text(item.tagline, "project tagline", 300),
      description: text(item.description, "project description", 2400),
      deliverables: textList(item.deliverables, "project deliverables", 12, 240),
      service: text(item.service, "project service", 120),
      mediaUrl,
      mediaKind,
    };
  });

  if (new Set(parsedConcepts.map((item) => item.id)).size !== parsedConcepts.length) {
    throw new Error("Project IDs must be unique.");
  }

  return {
    heroLines,
    heroImageUrl,
    studioLead: text(value.studioLead, "studio heading", 500),
    studioParagraphs,
    services: parsedServices,
    concepts: parsedConcepts,
  };
}
