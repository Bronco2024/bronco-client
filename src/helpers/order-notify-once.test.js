import { claimOrderNotify, hasOrderNotifyClaim } from "./order-notify-once";

describe("order-notify-once", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  test("claims only once per order id", () => {
    expect(claimOrderNotify("ord-a")).toBe(true);
    expect(hasOrderNotifyClaim("ord-a")).toBe(true);
    expect(claimOrderNotify("ord-a")).toBe(false);
    expect(claimOrderNotify("ord-b")).toBe(true);
  });

  test("ignores empty order id", () => {
    expect(claimOrderNotify("")).toBe(false);
    expect(hasOrderNotifyClaim("")).toBe(false);
  });
});
