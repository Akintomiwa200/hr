# Billing credits and card checkout

Platform administrators with the credits permission can create coupon codes, automatic discounts and company credit grants at `/admin/control/credits`.

Open any offer to edit its value, plan, expiry or company assignments. Select multiple companies to restrict an offer to those companies. Leave the selection empty to make it available to all companies. Open a company credit balance to add or remove credit with a recorded reason. Payment and card details are available from their respective lists.

Coupons are entered in Settings → Subscription. Automatic discounts apply to eligible plans when no coupon is entered. One offer applies per checkout, followed by available company credit. Amounts are in NGN. Credit grants and reservations are recorded in the credit activity ledger.

## Card payments

1. Apply the Prisma migrations and regenerate the client.
2. Set `PAYSTACK_SECRET_KEY` to your Paystack test or live secret key on the server.
3. Set `APP_URL` to the public HTTPS origin of the application.
4. Configure the Paystack webhook URL as `https://YOUR_HOST/api/webhooks/paystack`. If using Paystack's signing secret, set `PAYSTACK_WEBHOOK_SECRET` to that secret.
5. Test a payment in Paystack test mode before enabling live payments.

The customer enters card details on Paystack's hosted checkout. The app stores only masked card metadata after verification. This flow performs a one-time payment for the selected 30-day period. It does not automatically charge saved cards.

Card records are attached to the company that completed the payment. Administrators can remove the local masked record. Removing it does not cancel or alter anything at Paystack.

Payment confirmation is checked with Paystack on the server. Pending payments can be reviewed in the Payments tab. Reconciliation releases reserved credit only when Paystack reports a failed transaction. A checkout with an uncertain provider response remains pending until it can be verified.

When Paystack is not configured, the existing Selar subscription flow remains available. Platform coupons, discounts and credits are applied through the Paystack checkout flow.
