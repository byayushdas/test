import { CartItem, FarmerHarvestItem } from "@/types/processor";

let cartState: CartItem[] = [];
let listeners: (() => void)[] = [];

function notify() {
  listeners.forEach(l => l());
}

export const cartService = {
  getCartItems(): CartItem[] {
    return cartState;
  },

  addToCart(harvestItem: FarmerHarvestItem, _qty?: number) {
    const fullBatchQty = harvestItem.quantity;
    const existing = cartState.find(item => item.harvestItem.id === harvestItem.id);
    if (existing) {
      // Full-batch purchases only: keep entire batch quantity
      existing.selectedQuantity = fullBatchQty;
    } else {
      cartState.push({
        harvestItem,
        selectedQuantity: fullBatchQty
      });
    }
    notify();
  },

  updateQuantity(harvestItemId: string, _newQty: number) {
    const item = cartState.find(i => i.harvestItem.id === harvestItemId);
    if (item) {
      item.selectedQuantity = item.harvestItem.quantity;
      notify();
    }
  },

  removeFromCart(harvestItemId: string) {
    cartState = cartState.filter(i => i.harvestItem.id !== harvestItemId);
    notify();
  },

  clearCart() {
    cartState = [];
    notify();
  },

  getCartTotals() {
    const subtotal = cartState.reduce((sum, item) => {
      return sum + (item.harvestItem.pricePerUnit * item.selectedQuantity);
    }, 0);
    const tax = Math.round(subtotal * 0.05); // 5% GST
    const platformFee = Math.round(subtotal * 0.02); // 2% Platform Fee
    const total = subtotal + tax + platformFee;
    return { subtotal, tax, platformFee, total, itemCount: cartState.length };
  },

  subscribe(listener: () => void) {
    listeners.push(listener);
    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  }
};
