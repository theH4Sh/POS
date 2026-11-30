import { useEffect, useRef } from "react";

/**
 * useKeyboardShortcuts
 * 
 * Centralized keyboard shortcut handler.
 * All shortcuts use Alt+Key to avoid conflicts.
 * 
 * @param {Object} actions - Map of action callbacks
 * @param {Function} actions.navigateCheckout - Alt+1
 * @param {Function} actions.navigateInventory - Alt+2
 * @param {Function} actions.navigateAnalytics - Alt+3
 * @param {Function} actions.focusSearch - Alt+S
 * @param {Function} actions.focusBarcode - Alt+B
 * @param {Function} actions.newCart - Alt+N
 * @param {Function} actions.deleteCart - Alt+W
 * @param {Function} actions.checkout - Alt+Enter
 * @param {Function} actions.printReceipt - Alt+P
 * @param {Function} actions.prevCart - Alt+ArrowLeft
 * @param {Function} actions.focusLatestQuantity - Alt+Q
 * @param {Function} actions.focusPrevItem - Alt+ArrowUp
 * @param {Function} actions.focusNextItem - Alt+ArrowDown
 * @param {Function} actions.cycleDiscount - Alt+D
 * @param {Function} actions.toggleCustomDiscount - Alt+C
 */
export default function useKeyboardShortcuts(actions = {}) {
    const handlerRef = useRef(actions);
    handlerRef.current = actions;

    useEffect(() => {
        const handler = (e) => {
            const currentActions = handlerRef.current;

            // Only handle Alt+Key combos
            if (!e.altKey) return;

            const tag = document.activeElement?.tagName;

            let matched = false;

            switch (e.key) {
                // Navigation
                case "1":
                    if (currentActions.navigateCheckout) { currentActions.navigateCheckout(); matched = true; }
                    break;
                case "2":
                    if (currentActions.navigateInventory) { currentActions.navigateInventory(); matched = true; }
                    break;
                case "3":
                    if (currentActions.navigateAnalytics) { currentActions.navigateAnalytics(); matched = true; }
                    break;

                // Focus (these SHOULD work even when typing, to switch fields)
                case "s":
                case "S":
                    if (currentActions.focusSearch) { currentActions.focusSearch(); matched = true; }
                    break;
                case "b":
                case "B":
                    if (currentActions.focusBarcode) { currentActions.focusBarcode(); matched = true; }
                    break;
                case "q":
                case "Q":
                    if (currentActions.focusLatestQuantity) { currentActions.focusLatestQuantity(); matched = true; }
                    break;
                case "ArrowUp":
                    if (currentActions.focusPrevItem) { currentActions.focusPrevItem(); matched = true; }
                    break;
                case "ArrowDown":
                    if (currentActions.focusNextItem) { currentActions.focusNextItem(); matched = true; }
                    break;
                case "d":
                case "D":
                    if (currentActions.cycleDiscount) { currentActions.cycleDiscount(); matched = true; }
                    break;
                case "c":
                case "C":
                    if (currentActions.toggleCustomDiscount) { currentActions.toggleCustomDiscount(); matched = true; }
                    break;

                // Cart operations (skip if typing in an input)
                case "n":
                case "N":
                    if (currentActions.newCart) { currentActions.newCart(); matched = true; }
                    break;
                case "w":
                case "W":
                    if (currentActions.deleteCart) { currentActions.deleteCart(); matched = true; }
                    break;

                // Checkout
                case "Enter":
                    if (currentActions.checkout) { currentActions.checkout(); matched = true; }
                    break;

                // Print
                case "p":
                case "P":
                    if (currentActions.printReceipt) { currentActions.printReceipt(); matched = true; }
                    break;

                // Cart tab switching
                case "ArrowLeft":
                    if (currentActions.prevCart) { currentActions.prevCart(); matched = true; }
                    break;
                case "ArrowRight":
                    if (currentActions.nextCart) { currentActions.nextCart(); matched = true; }
                    break;

                default:
                    break;
            }

            if (matched) {
                e.preventDefault();
                e.stopPropagation();
            }
        };

        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, []);
}
