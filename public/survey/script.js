const LEAD_ENDPOINT = '/api/leads';
const form = document.getElementById('leadForm');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const status = document.getElementById('formStatus');
  const button = form.querySelector('button[type="submit"]');
  if (!form.reportValidity()) return;
  const fields = Object.fromEntries(new FormData(form).entries());
  fields.consent = form.elements.consent.checked;
  fields.submission_id = sessionStorage.getItem('irSurveySubmissionId') || crypto.randomUUID();
  sessionStorage.setItem('irSurveySubmissionId', fields.submission_id);
  button.disabled = true;
  status.textContent = 'পাঠানো হচ্ছে...';
  try {
    const response = await fetch(LEAD_ENDPOINT, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(fields)
    });
    if (!response.ok) throw new Error('Submission failed');
    const result = await response.json();
    if (result.ok !== true) throw new Error('Submission not accepted');
    sessionStorage.removeItem('irSurveySubmissionId');
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({event: 'ir_lead_submitted'});
    window.gtag('event', 'generate_lead');
    window.setTimeout(() => window.location.assign('thanks.html'), 300);
  } catch (error) {
    status.textContent = 'এখন ফর্ম জমা দেওয়া যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    button.disabled = false;
  }
});
