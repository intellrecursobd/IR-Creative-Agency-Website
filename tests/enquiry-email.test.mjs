import assert from "node:assert/strict";
import test from "node:test";
import { buildEnquiryNotification } from "../app/lib/enquiry-email.mjs";

test("builds a restricted plain-text enquiry notification", () => {
  const message = buildEnquiryNotification(
    {
      name: "Ava Noor",
      email: "ava@example.com",
      brand: "North Star",
      services: ["Brand strategy & identity", "TVC production"],
      budget: "$10,000",
      deadline: "2027-01-15",
      brief: "We need a clear new brand direction and a launch film.",
    },
    "IR-12345678",
  );

  assert.equal(message.to, "intellrecurso.bd@gmail.com");
  assert.equal(message.from, "notifications@intellrecursocreative.com");
  assert.equal(message.replyTo, "ava@example.com");
  assert.equal(message.subject, "New project enquiry IR-12345678");
  assert.match(message.text, /Brand \/ company: North Star/);
  assert.match(message.text, /Services: Brand strategy & identity, TVC production/);
  assert.match(message.text, /launch film\./);
});
