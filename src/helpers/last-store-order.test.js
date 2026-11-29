import { loadLastStoreOrder, saveLastStoreOrder } from "./last-store-order";

describe("last-store-order", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  test("saves and loads an order summary", () => {
    saveLastStoreOrder({
      orderId: "ord-1",
      totalPrice: 150,
      city: "סחנין",
    });
    expect(loadLastStoreOrder()).toEqual(
      expect.objectContaining({
        orderId: "ord-1",
        totalPrice: 150,
        city: "סחנין",
      })
    );
  });

  test("ignores empty order id", () => {
    saveLastStoreOrder({ totalPrice: 10 });
    expect(loadLastStoreOrder()).toBeNull();
  });
});
