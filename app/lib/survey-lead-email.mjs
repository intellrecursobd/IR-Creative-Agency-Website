/**
 * @typedef {{
 *   name: string;
 *   phone: string;
 *   business: string;
 *   businessType: string;
 *   platform: string;
 *   domainStatus: string;
 *   social: string;
 *   siteType: string;
 *   budget: string;
 *   notes: string;
 * }} SurveyLeadNotificationDetails
 */

/**
 * @param {SurveyLeadNotificationDetails} lead
 * @param {string} reference
 */
export function buildSurveyLeadNotification(lead, reference) {
  return {
    to: "intellrecurso.bd@gmail.com",
    from: "notifications@intellrecursocreative.com",
    subject: `New website survey lead ${reference}`,
    text: [
      `A new website survey response was received (${reference}).`,
      "",
      `Name: ${lead.name}`,
      `Phone: ${lead.phone}`,
      `Business name: ${lead.business}`,
      `Business type: ${lead.businessType}`,
      `Current platform: ${lead.platform}`,
      `Domain status: ${lead.domainStatus}`,
      `Social page: ${lead.social || "Not provided"}`,
      `Website type: ${lead.siteType}`,
      `Budget: ${lead.budget}`,
      "",
      "Additional website requirements:",
      lead.notes || "Not provided",
      "",
      "View all leads in the private Google Sheet:",
      "https://docs.google.com/spreadsheets/d/13dqk92h5T3F_kOdql9y7-1lljyoJxkGAMjXPer0J1nc/edit",
    ].join("\n"),
  };
}
