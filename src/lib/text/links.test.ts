import { describe, expect, it } from "vitest";
import { linkLabel, textWithLinks } from "./links";

describe("textWithLinks", () => {
  it("leaves text with no link as it is", () => {
    expect(textWithLinks("Just turn up at 8pm.")).toEqual([{ kind: "text", text: "Just turn up at 8pm." }]);
  });

  it("names a WhatsApp group link and keeps the text around it", () => {
    const parts = textWithLinks("Join here: https://chat.whatsapp.com/HmiOE6UEfs0FYXdKDFb0sn?s=cl&p=i&iam=2 and say salam.");
    expect(parts).toEqual([
      { kind: "text", text: "Join here: " },
      { kind: "link", href: "https://chat.whatsapp.com/HmiOE6UEfs0FYXdKDFb0sn?s=cl&p=i&iam=2", label: "Join the WhatsApp group" },
      { kind: "text", text: " and say salam." },
    ]);
  });

  it("leaves a full stop or bracket after a link out of it", () => {
    expect(textWithLinks("See https://example.org/a.")[1]).toEqual({ kind: "link", href: "https://example.org/a", label: "Open example.org" });
    expect(textWithLinks("(https://example.org)")[1]).toMatchObject({ href: "https://example.org/" });
  });

  it("keeps a bracket that belongs to the address", () => {
    expect(textWithLinks("https://en.wikipedia.org/wiki/Club_(football)")[0]).toMatchObject({
      href: "https://en.wikipedia.org/wiki/Club_(football)",
    });
  });

  it("only makes web addresses into links", () => {
    expect(textWithLinks("javascript:alert(1) or mailto:a@b.com")).toEqual([{ kind: "text", text: "javascript:alert(1) or mailto:a@b.com" }]);
  });

  it("finds more than one link", () => {
    const links = textWithLinks("https://instagram.com/deensquad https://wa.me/447700900123").filter((p) => p.kind === "link");
    expect(links.map((l) => l.kind === "link" && l.label)).toEqual(["See it on Instagram", "Message on WhatsApp"]);
  });
});

describe("linkLabel", () => {
  it("falls back to the site's name without www", () => {
    expect(linkLabel(new URL("https://www.mysl.co.uk/trials"))).toBe("Open mysl.co.uk");
  });
});
