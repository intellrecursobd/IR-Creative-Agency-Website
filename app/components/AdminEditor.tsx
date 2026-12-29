"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import {
  DEFAULT_SITE_CONTENT,
  type ManagedConcept,
  type ManagedService,
  type SiteContent,
} from "../lib/site-content";

type ContentResponse = { content?: SiteContent | null; error?: string };
type UploadResponse = { url?: string; kind?: "image" | "video"; error?: string };

export default function AdminEditor() {
  const [content, setContent] = useState<SiteContent>(DEFAULT_SITE_CONTENT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/admin/content")
      .then(async (response) => {
        const result = (await response.json()) as ContentResponse;
        if (response.status === 401) {
          window.location.assign("/admin/login");
          return;
        }
        if (!response.ok) throw new Error(result.error || "Could not load content.");
        if (active && result.content) setContent(result.content);
      })
      .catch((failure: unknown) => {
        if (active) setError(failure instanceof Error ? failure.message : "Could not load content.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function updateService(index: number, patch: Partial<ManagedService>) {
    setContent((current) => ({
      ...current,
      services: current.services.map((service, itemIndex) =>
        itemIndex === index ? { ...service, ...patch } : service,
      ),
    }));
    setMessage("");
  }

  function updateConcept(index: number, patch: Partial<ManagedConcept>) {
    setContent((current) => ({
      ...current,
      concepts: current.concepts.map((concept, itemIndex) =>
        itemIndex === index ? { ...concept, ...patch } : concept,
      ),
    }));
    setMessage("");
  }

  async function uploadMedia(index: number, file: File) {
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const result = (await response.json()) as UploadResponse;
      if (response.status === 401) {
        window.location.assign("/admin/login");
        return;
      }
      if (!response.ok || !result.url || !result.kind) {
        throw new Error(result.error || "The file could not be uploaded.");
      }
      updateConcept(index, { mediaUrl: result.url, mediaKind: result.kind });
      setMessage("Upload complete. Save changes to publish it.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The file could not be uploaded.");
    }
  }

  async function uploadHeroImage(file: File) {
    setError("");
    setMessage("");
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file for the homepage.");
      return;
    }
    try {
      const response = await fetch("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const result = (await response.json()) as UploadResponse;
      if (response.status === 401) {
        window.location.assign("/admin/login");
        return;
      }
      if (!response.ok || !result.url || result.kind !== "image") {
        throw new Error(result.error || "The image could not be uploaded.");
      }
      setContent((current) => ({ ...current, heroImageUrl: result.url ?? "" }));
      setMessage("Image uploaded. Save changes to publish it.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The image could not be uploaded.");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(content),
      });
      const result = (await response.json()) as { error?: string };
      if (response.status === 401) {
        window.location.assign("/admin/login");
        return;
      }
      if (!response.ok) throw new Error(result.error || "Changes could not be saved.");
      setMessage("Changes saved and published.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Changes could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    const response = await fetch("/api/admin/logout", { method: "POST" });
    if (!response.ok) {
      setError("Sign out could not be completed. Please close this browser window.");
      return;
    }
    window.location.assign("/admin/login");
  }

  return (
    <main className="admin-page cms-page">
      <div className="admin-shell">
        <header className="admin-header">
          <div>
            <p className="section-label">INTELLRECURSO CREATIVE / CONTENT STUDIO</p>
            <h1>Website editor</h1>
            <p>Edit your homepage copy, services, projects, and uploaded media.</p>
          </div>
          <div className="admin-links">
            <a href="/" target="_blank" rel="noreferrer">View website</a>
            <button type="button" className="cms-link-button" onClick={signOut}>Sign out</button>
          </div>
        </header>

        {loading ? <p>Loading saved website content…</p> : (
          <form className="cms-form" onSubmit={save}>
            <section className="cms-section">
              <div className="cms-section-heading">
                <div><p className="section-label">01 / HOMEPAGE</p><h2>Opening copy</h2></div>
              </div>
              <label>
                Hero text <span>One line per sentence</span>
                <textarea
                  rows={3}
                  value={content.heroLines.join("\n")}
                  onChange={(event) => {
                    setContent((current) => ({ ...current, heroLines: event.target.value.split("\n") }));
                    setMessage("");
                  }}
                />
              </label>
              <div className="cms-media">
                {content.heroImageUrl && <Image src={content.heroImageUrl} alt="Homepage hero preview" width={480} height={270} unoptimized />}
                <label className="cms-upload">
                  Homepage hero image <span>Maximum 50 MB; JPEG, PNG, WebP or AVIF</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void uploadHeroImage(file);
                      event.target.value = "";
                    }}
                  />
                </label>
                {content.heroImageUrl && <button type="button" className="cms-remove-button" onClick={() => setContent((current) => ({ ...current, heroImageUrl: "" }))}>Use default image</button>}
              </div>
              <label>
                Studio introduction
                <textarea
                  rows={2}
                  value={content.studioLead}
                  onChange={(event) => {
                    setContent((current) => ({ ...current, studioLead: event.target.value }));
                    setMessage("");
                  }}
                />
              </label>
              {content.studioParagraphs.map((paragraph, index) => (
                <label key={index}>
                  Studio paragraph {index + 1}
                  <textarea
                    rows={3}
                    value={paragraph}
                    onChange={(event) => {
                      setContent((current) => ({
                        ...current,
                        studioParagraphs: current.studioParagraphs.map((item, itemIndex) =>
                          itemIndex === index ? event.target.value : item,
                        ),
                      }));
                      setMessage("");
                    }}
                  />
                </label>
              ))}
            </section>

            <section className="cms-section">
              <div className="cms-section-heading">
                <div><p className="section-label">02 / SERVICES</p><h2>What you offer</h2></div>
                <button
                  type="button"
                  className="cms-secondary-button"
                  onClick={() => setContent((current) => ({
                    ...current,
                    services: [...current.services, { title: "", short: "", description: "", deliverables: [] }],
                  }))}
                >Add service</button>
              </div>
              {content.services.map((service, index) => (
                <article className="cms-card" key={`service-${index}`}>
                  <div className="cms-card-heading"><h3>Service {String(index + 1).padStart(2, "0")}</h3>
                    <button type="button" className="cms-remove-button" onClick={() => setContent((current) => ({
                      ...current,
                      services: current.services.filter((_, itemIndex) => itemIndex !== index),
                    }))}>Remove</button>
                  </div>
                  <div className="cms-fields">
                    <label>Title<input maxLength={120} value={service.title} onChange={(event) => updateService(index, { title: event.target.value })}/></label>
                    <label>Short summary<input maxLength={300} value={service.short} onChange={(event) => updateService(index, { short: event.target.value })}/></label>
                    <label className="cms-field-wide">Description<textarea rows={3} maxLength={2400} value={service.description} onChange={(event) => updateService(index, { description: event.target.value })}/></label>
                    <label className="cms-field-wide">Deliverables <span>One per line</span><textarea rows={3} value={service.deliverables.join("\n")} onChange={(event) => updateService(index, { deliverables: event.target.value.split("\n") })}/></label>
                  </div>
                </article>
              ))}
            </section>

            <section className="cms-section">
              <div className="cms-section-heading">
                <div><p className="section-label">03 / PORTFOLIO</p><h2>Projects and media</h2></div>
                <button
                  type="button"
                  className="cms-secondary-button"
                  onClick={() => setContent((current) => ({
                    ...current,
                    concepts: [...current.concepts, {
                      id: `project-${crypto.randomUUID().slice(0, 8)}`,
                      title: "", category: "Branding", label: "Selected work", type: "",
                      className: "custom", tagline: "", description: "", deliverables: [],
                      service: "", mediaUrl: "", mediaKind: "image",
                    }],
                  }))}
                >Add project</button>
              </div>
              {content.concepts.map((concept, index) => (
                <article className="cms-card" key={concept.id}>
                  <div className="cms-card-heading"><h3>{concept.title || `Project ${String(index + 1).padStart(2, "0")}`}</h3>
                    <button type="button" className="cms-remove-button" onClick={() => setContent((current) => ({
                      ...current,
                      concepts: current.concepts.filter((_, itemIndex) => itemIndex !== index),
                    }))}>Remove</button>
                  </div>
                  <div className="cms-fields">
                    <label>Title<input maxLength={160} value={concept.title} onChange={(event) => updateConcept(index, { title: event.target.value })}/></label>
                    <label>Category<input maxLength={100} value={concept.category} onChange={(event) => updateConcept(index, { category: event.target.value })}/></label>
                    <label>Card label<input maxLength={100} value={concept.label} onChange={(event) => updateConcept(index, { label: event.target.value })}/></label>
                    <label>Project type<input maxLength={160} value={concept.type} onChange={(event) => updateConcept(index, { type: event.target.value })}/></label>
                    <label>Tagline<input maxLength={300} value={concept.tagline} onChange={(event) => updateConcept(index, { tagline: event.target.value })}/></label>
                    <label>Related service<input maxLength={120} value={concept.service} onChange={(event) => updateConcept(index, { service: event.target.value })}/></label>
                    <label className="cms-field-wide">Description<textarea rows={3} maxLength={2400} value={concept.description} onChange={(event) => updateConcept(index, { description: event.target.value })}/></label>
                    <label className="cms-field-wide">Deliverables <span>One per line</span><textarea rows={3} value={concept.deliverables.join("\n")} onChange={(event) => updateConcept(index, { deliverables: event.target.value.split("\n") })}/></label>
                  </div>
                  <div className="cms-media">
                    {concept.mediaUrl && (concept.mediaKind === "video"
                      ? <video src={concept.mediaUrl} controls preload="metadata" />
                      : <Image src={concept.mediaUrl} alt={`Preview for ${concept.title || "project"}`} width={480} height={270} unoptimized />)}
                    <label className="cms-upload">
                      Replace with image or video <span>Maximum 50 MB; MP4, WebM, MOV, JPEG, PNG, WebP or AVIF</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void uploadMedia(index, file);
                          event.target.value = "";
                        }}
                      />
                    </label>
                    {concept.mediaUrl && <button type="button" className="cms-remove-button" onClick={() => updateConcept(index, { mediaUrl: "", mediaKind: "image" })}>Remove media</button>}
                  </div>
                </article>
              ))}
            </section>

            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="cms-success" role="status">{message}</p>}
            <div className="cms-save-bar">
              <p>Changes are published when you save.</p>
              <button className="button button-dark" type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save and publish"}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
