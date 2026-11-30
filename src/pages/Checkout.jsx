import ScanProductsCard from "../components/ScanProductsCard";
import CartItemsCard from "../components/CartItemsCard";
import ReceiptCard from "../components/ReceiptCard";
import LowStockAlerts from "../components/LowStockAlerts";
import { useState, useEffect, useRef, useMemo } from "react";
import { Plus, X, Trash2 } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { toast } from "react-hot-toast";
import useKeyboardShortcuts from "../hooks/useKeyboardShortcuts";

const Checkout = () => {
  const { user, carts, setCarts, activeCartIndex, setActiveCartIndex, discount, setDiscount } = useOutletContext();
  const [lastOrder, setLastOrder] = useState(null);
  const [showCustomDiscount, setShowCustomDiscount] = useState(false);
  const [autoPrint, setAutoPrint] = useState(false);
  const [lowStockThresholds, setLowStockThresholds] = useState({ default: 20 });
  const [amountReceived, setAmountReceived] = useState("");
  const [ntnNumber, setNtnNumber] = useState("1234567-8");

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const settings = await window.api.getSettings();
        if (settings.autoPrintCheckout !== undefined) {
          setAutoPrint(settings.autoPrintCheckout);
        }
        if (settings.ntnNumber !== undefined) {
          setNtnNumber(settings.ntnNumber || "");
        }
        if (settings.lowStockThreshold !== undefined) {
          const thresholds = { default: parseInt(settings.lowStockThreshold) || 20 };
          const categories = ["medicine", "cosmetics", "supplements", "medical-devices", "others"];
          categories.forEach(cat => {
            const key = `lowStockThreshold_${cat}`;
            if (settings[key]) {
              thresholds[cat] = parseInt(settings[key]);
            }
          });
          setLowStockThresholds(thresholds);
        }
      } catch (err) {
        console.error("Error loading settings:", err);
      }
    };
    fetchSettings();
  }, []);

  // Refs for focusing inputs via shortcuts
  const barcodeRef = useRef(null);
  const searchRef = useRef(null);

  const cart = carts[activeCartIndex] || [];

  const setCart = (newCart) => {
    const newCarts = [...carts];
    newCarts[activeCartIndex] = newCart;
    setCarts(newCarts);
  };

  const addNewCart = () => {
    setCarts([...carts, []]);
    setActiveCartIndex(carts.length);
  };

  const deleteCart = (index) => {
    if (carts.length === 1) {
      // If it's the only cart, just clear it instead of deleting
      setCart([]);
      return;
    }
    const newCarts = carts.filter((_, i) => i !== index);
    setCarts(newCarts);
    if (activeCartIndex >= newCarts.length) {
      setActiveCartIndex(newCarts.length - 1);
    } else if (activeCartIndex === index) {
      setActiveCartIndex(Math.max(0, index - 1));
    }
  };

  const handleProductScanned = (product) => {
    // Clear the previous order preview as soon as a new item is added
    if (lastOrder) setLastOrder(null);

    // Check if product already in cart
    const existingItem = cart.find((item) => item.id === product.id);

    if (existingItem) {
      // Prevent exceeding available stock
      if (existingItem.quantity + 1 > existingItem.stock) {
        toast.error(`Only ${existingItem.stock} available for ${existingItem.name}`);
        return;
      }

      // Update cart quantity
      setCart(
        cart.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        )
      );
    } else {
      // If product has no stock or stock is zero
      const available = Number.isFinite(product.quantity) ? product.quantity : 0;
      if (available <= 0) {
        toast.error(`${product.name} is out of stock`);
        return;
      }

      setCart([...cart, { ...product, stock: available, quantity: 1 }]);
    }
  };

  const handleUpdateQuantity = (productId, newQuantity) => {
    const item = cart.find((c) => c.id === productId);
    if (!item) return;

    // Allow negative quantities for refunds, but don't exceed stock in positive direction
    if (newQuantity > 0 && newQuantity > (item.stock ?? 0)) {
      toast.error(`Only ${item.stock} available for ${item.name}`);
      return;
    }

    // Only remove if explicitly set to 0 and not trying to refund
    if (newQuantity === 0 && item.quantity > 0) {
      // Allow removing by trash icon, but clicking minus from 1 should go to 0, then -1, -2...
      // So we update, don't remove automatically
    }

    setCart(
      cart.map((item) =>
        item.id === productId ? { ...item, quantity: newQuantity } : item
      )
    );
  };

  const handleRemoveItem = (productId) => {
    setCart(cart.filter((item) => item.id !== productId));
  };

  const handleClearCart = () => {
    setCart([]);
    setDiscount(0);
    setAmountReceived("");
    setLastOrder(null);
  };

  const switchCart = (index) => {
    setActiveCartIndex(index);
    setAmountReceived("");
  };

  const handleCheckout = async () => {
    if (cart.length === 0) {
      toast.error("Cart is empty!");
      return;
    }

    const total = Math.round(cart
      .reduce((acc, item) => acc + parseFloat(item.salePrice) * item.quantity, 0));

    const discountAmount = Math.round(total * discount / 100);
    const finalTotal = total - discountAmount;

    const isRefund = finalTotal < 0;

    if (!isRefund) {
      for (const item of cart) {
        if (item.quantity > (item.stock ?? 0)) {
          toast.error(`Cannot checkout ${item.quantity} of ${item.name}. Only ${item.stock} available.`);
          return;
        }
      }
    }

    try {
      const cashIn = amountReceived === "" ? null : Number(amountReceived);
      const changeDue =
        cashIn !== null && !Number.isNaN(cashIn) && !isRefund
          ? Math.round(cashIn - finalTotal)
          : null;

      const result = await window.api.createOrder({
        items: cart,
        total: finalTotal,
        discount: discountAmount,
        cashIn: isRefund ? 0 : (cashIn !== null && !Number.isNaN(cashIn) ? Math.round(cashIn) : 0),
        cashOut: isRefund ? Math.abs(finalTotal) : (changeDue !== null && changeDue > 0 ? changeDue : 0),
        operatorId: user?.id, // Redundancy for attribution
      });

      if (!result || !result.success) {
        toast.error(result?.message || 'Order failed');
        return;
      }

      setLastOrder({
        items: cart,
        total: finalTotal,
        originalTotal: total,
        discount: discount,
        discountAmount: discountAmount,
        amountReceived: cashIn !== null && !Number.isNaN(cashIn) ? Math.round(cashIn) : null,
        cashIn: isRefund ? 0 : (cashIn !== null && !Number.isNaN(cashIn) ? Math.round(cashIn) : 0),
        cashOut: isRefund ? Math.abs(finalTotal) : (changeDue !== null && changeDue > 0 ? changeDue : 0),
        changeDue,
        date: new Date().toLocaleString(),
        isRefund: isRefund,
      });

      toast.success(isRefund ? "Refund processed!" : "Order completed successfully!");
      setCart([]);
      setDiscount(0);
      setAmountReceived("");

      // Trigger auto-print if enabled
      if (autoPrint) {
        setTimeout(() => {
          window.api.print();
        }, 300); // Small delay to ensure receipt preview has updated
      }
    } catch (err) {
      toast.error("Error processing order: " + err.message);
    }
  };

  // Keyboard shortcuts for checkout page
  const shortcutActions = useMemo(() => ({
    focusSearch: () => { searchRef.current?.focus(); searchRef.current?.select(); },
    focusBarcode: () => { barcodeRef.current?.focus(); barcodeRef.current?.select(); },
    focusLatestQuantity: () => {
      const inputs = document.querySelectorAll('input[data-qty-input="true"]');
      if (inputs.length > 0) {
        const lastInput = inputs[inputs.length - 1];
        lastInput.focus();
        lastInput.select();
      }
    },
    focusPrevItem: () => {
      const inputs = Array.from(document.querySelectorAll('input[data-qty-input="true"]'));
      const index = inputs.indexOf(document.activeElement);
      if (index > 0) {
        inputs[index - 1].focus();
        inputs[index - 1].select();
      }
    },
    focusNextItem: () => {
      const inputs = Array.from(document.querySelectorAll('input[data-qty-input="true"]'));
      const index = inputs.indexOf(document.activeElement);
      if (index !== -1 && index < inputs.length - 1) {
        inputs[index + 1].focus();
        inputs[index + 1].select();
      }
    },
    cycleDiscount: () => {
      // Toggle logic: 0 -> 3 -> 5 -> 10 -> 0
      let next = 0;
      if (discount === 0) next = 3;
      else if (discount === 3) next = 5;
      else if (discount === 5) next = 10;
      else next = 0;

      setDiscount(next);
      toast.success(`Discount set to ${next}%`);
    },
    newCart: () => addNewCart(),



    toggleCustomDiscount: () => {
      setShowCustomDiscount(prev => !prev);
      toast.success(`Custom discount input ${!showCustomDiscount ? 'enabled' : 'hidden'}`);
    },
    deleteCart: () => deleteCart(activeCartIndex),
    checkout: () => handleCheckout(),
    printReceipt: () => window.api.print(),
    prevCart: () => {
      if (activeCartIndex > 0) setActiveCartIndex(activeCartIndex - 1);
    },
    nextCart: () => {
      if (activeCartIndex < carts.length - 1) setActiveCartIndex(activeCartIndex + 1);
    },
  }), [activeCartIndex, carts.length, cart, discount, showCustomDiscount, amountReceived]);

  useKeyboardShortcuts(shortcutActions);

  return (
    <div className="flex flex-col gap-6 p-6 bg-gradient-to-br from-blue-50 to-indigo-100 min-h-screen">
      {/* Top Section: Cart and Lookup - HIDDEN ON PRINT */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 print-hidden">
        {/* Left Col: Cart (Larger) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Cart Tabs - Modern Segmented Control */}
          <div className="flex items-center justify-between bg-white p-2 rounded-2xl shadow-sm border border-gray-200">
            <div className="flex gap-1 overflow-x-auto no-scrollbar mask-gradient">
              {carts.map((cartItems, index) => (
                <div
                  key={index}
                  className={`relative group flex items-center pr-2 rounded-xl transition-all duration-300 ease-out cursor-pointer select-none ${activeCartIndex === index
                    ? 'bg-blue-600 text-white shadow-md ring-2 ring-blue-200'
                    : 'bg-transparent text-gray-500 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  onClick={() => switchCart(index)}
                >
                  <div className="px-4 py-2.5 font-semibold text-sm whitespace-nowrap">
                    Customer {index + 1}
                  </div>

                  {cartItems.length > 0 && (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full mr-1 transition-colors ${activeCartIndex === index
                      ? 'bg-white text-blue-600'
                      : 'bg-gray-200 text-gray-600 group-hover:bg-gray-300'
                      }`}>
                      {cartItems.length}
                    </span>
                  )}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteCart(index);
                    }}
                    className={`p-1.5 rounded-full mr-1 transition-all opacity-0 group-hover:opacity-100 ${activeCartIndex === index
                      ? 'hover:bg-blue-500 text-white opacity-80'
                      : 'hover:bg-red-100 text-gray-400 hover:text-red-600'
                      }`}
                    title={carts.length > 1 ? "Delete cart" : "Clear cart"}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pl-4 border-l border-gray-100 ml-2">
              <button
                onClick={addNewCart}
                className="flex items-center justify-center h-10 w-10 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-700 hover:scale-105 active:scale-95 transition-all shadow-sm border border-blue-100"
                title="New Customer"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>

          <CartItemsCard
            cart={cart}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onClearCart={handleClearCart}
            onCheckout={handleCheckout}
            discount={discount}
            onDiscountChange={setDiscount}
            showCustomDiscount={showCustomDiscount}
            amountReceived={amountReceived}
            onAmountReceivedChange={setAmountReceived}
          />
        </div>

        {/* Right Col: Lookup (Smaller/Narrower) */}
        <div className="lg:col-span-1 space-y-6">
          <ScanProductsCard
            onProductScanned={handleProductScanned}
            barcodeRef={barcodeRef}
            searchRef={searchRef}
            lowStockThresholds={lowStockThresholds}
          />
        </div>
      </div>

      {/* Bottom Section: Receipt and Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-gray-200 pt-8 mt-4 print:border-none print:pt-0 print:mt-0">
        <ReceiptCard cart={cart} lastOrder={lastOrder} discount={discount} amountReceived={amountReceived} ntnNumber={ntnNumber} />
        <div className="space-y-6 print-hidden">
          <h3 className="text-lg font-black text-gray-900 tracking-tight flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-500"></span>
            Inventory Insights
          </h3>
          <LowStockAlerts />
        </div>
      </div>
    </div>
  );
};

export default Checkout;