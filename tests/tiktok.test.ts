import { describe, expect, it } from "vitest";
import { tiktokCaption } from "../src/publishers/tiktok";

describe("tiktokCaption", () => {
  it("usa a descrição completa e as hashtags", () => {
    expect(tiktokCaption({ title: "Clutch", description: "Clutch\n\nSegue lá!", tags: ["Valorant", "#red dead"] })).toBe("Clutch\n\nSegue lá!\n\n#Valorant #reddead");
  });
  it("cai no título quando não há descrição", () => {
    expect(tiktokCaption({ title: "Clutch", description: "", tags: [] })).toBe("Clutch");
  });
});
