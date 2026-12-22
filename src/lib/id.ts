import { randomBytes } from "node:crypto";
export const createId = () => "c" + randomBytes(12).toString("hex");