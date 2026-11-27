import hmac
import hashlib
import uuid
import razorpay
from decimal import Decimal
from flask import current_app


class PaymentGatewayService:
    """
    Commercial payment gateway abstraction service for GearShift Auto.
    Supports official Razorpay SDK integration when API keys are configured,
    and a strictly labelled development mode when credentials are not configured.
    """

    @staticmethod
    def is_gateway_configured():
        """Check if Razorpay API keys are configured in environment."""
        key_id = (current_app.config.get('RAZORPAY_KEY_ID') or '').strip()
        key_secret = (current_app.config.get('RAZORPAY_KEY_SECRET') or '').strip()
        # Disallow empty or obvious dummy placeholders
        return bool(key_id and key_secret and not key_id.startswith('rzp_test_placeholder'))

    @classmethod
    def get_client(cls):
        """Returns initialized Razorpay client if configured, else None."""
        if cls.is_gateway_configured():
            key_id = current_app.config.get('RAZORPAY_KEY_ID')
            key_secret = current_app.config.get('RAZORPAY_KEY_SECRET')
            return razorpay.Client(auth=(key_id, key_secret))
        return None

    @classmethod
    def create_order(cls, amount, currency='INR', receipt=None, notes=None):
        """
        Creates a payment gateway order.
        
        Args:
            amount: Decimal or float amount in INR
            currency: 'INR'
            receipt: unique internal receipt or invoice reference
            notes: dict with contextual metadata
        
        Returns:
            dict containing gateway order details
        """
        amt_decimal = Decimal(str(amount)).quantize(Decimal('0.01'))
        amt_paise = int(amt_decimal * 100)

        client = cls.get_client()
        if client:
            try:
                order_payload = {
                    'amount': amt_paise,
                    'currency': currency,
                    'receipt': str(receipt or f"rcpt_{uuid.uuid4().hex[:10]}")[:40],
                    'notes': notes or {}
                }
                order = client.order.create(data=order_payload)
                return {
                    'success': True,
                    'gateway_order_id': order.get('id'),
                    'amount': float(amt_decimal),
                    'amount_paise': amt_paise,
                    'currency': currency,
                    'key_id': current_app.config.get('RAZORPAY_KEY_ID'),
                    'is_live': True,
                    'mode': 'razorpay'
                }
            except Exception as e:
                current_app.logger.error(f"Razorpay order creation failed: {e}")
                return {
                    'success': False,
                    'error': f"Payment gateway communication error: {str(e)}"
                }

        # Development / Sandbox Mode
        dev_order_id = f"order_dev_{uuid.uuid4().hex[:14]}"
        return {
            'success': True,
            'gateway_order_id': dev_order_id,
            'amount': float(amt_decimal),
            'amount_paise': amt_paise,
            'currency': currency,
            'key_id': 'rzp_test_dev_mode',
            'is_live': False,
            'mode': 'development',
            'notes': 'Razorpay gateway keys not configured in environment. Development payment mode is active.'
        }

    @classmethod
    def verify_payment_signature(cls, order_id, payment_id, signature):
        """
        Cryptographically verifies the authenticity of a completed payment.
        Requires genuine Razorpay credentials and HMAC-SHA256 signature verification.
        Development mode cannot simulate or bypass cryptographic verification.
        
        Args:
            order_id: Razorpay order ID
            payment_id: Razorpay payment ID
            signature: HMAC SHA256 signature from client
        
        Returns:
            bool: True if cryptographic signature is valid, False otherwise
        """
        if not order_id or not payment_id or not signature:
            return False

        key_secret = (current_app.config.get('RAZORPAY_KEY_SECRET') or '').strip()
        if not key_secret or key_secret.startswith('rzp_test_placeholder'):
            current_app.logger.warning("Payment signature verification rejected: Razorpay credentials are not configured in environment.")
            return False

        try:
            # Direct cryptographic signature verification using HMAC-SHA256
            msg = f"{order_id}|{payment_id}".encode('utf-8')
            expected_sig = hmac.new(key_secret.encode('utf-8'), msg, hashlib.sha256).hexdigest()
            return hmac.compare_digest(expected_sig, signature)
        except Exception as e:
            current_app.logger.error(f"Razorpay signature check error: {e}")
            return False

    @classmethod
    def verify_webhook_signature(cls, payload_body, signature):
        """
        Verifies Razorpay webhook signature header.
        
        Args:
            payload_body: Raw request body (bytes or str)
            signature: Value of X-Razorpay-Signature header
        
        Returns:
            bool: True if authentic webhook, False otherwise
        """
        webhook_secret = (current_app.config.get('RAZORPAY_WEBHOOK_SECRET') or '').strip()
        if not webhook_secret or not signature:
            return False

        if isinstance(payload_body, str):
            payload_body = payload_body.encode('utf-8')

        expected_sig = hmac.new(webhook_secret.encode('utf-8'), payload_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected_sig, signature)
