/**
 * @typedef {{
 *   name: string;
 *   email: string;
 *   brand: string;
 *   services: string[];
 *   budget: string;
 *   deadline: string;
 *   brief: string;
 * }} EnquiryNotificationDetails
 */

/**
 * @param {EnquiryNotificationDetails} enquiry
 * @param {string} reference
 */
export function buildEnquiryNotification(enquiry, reference) {
  return {
    to: "intellrecurso.bd@gmail.com",
    from: "notifications@intellrecursocreative.com",
    replyTo: enquiry.email,
    subject: `New project enquiry ${reference}`,
    text: [
      `A new project enquiry was submitted (${reference}).`,
      "",
      `Name: ${enquiry.name}`,
      `Email: ${enquiry.email}`,
      `Brand / company: ${enquiry.brand || "Not provided"}`,
      `Services: ${enquiry.services.join(", ")}`,
      `Budget range: ${enquiry.budget || "Not provided"}`,
      `Ideal launch date: ${enquiry.deadline || "Not provided"}`,
      "",
      "Project brief:",
      enquiry.brief,
    ].join("\n"),
  };
}
