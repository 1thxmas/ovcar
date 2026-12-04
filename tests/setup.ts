process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://ovcar:ovcar@localhost:5432/ovcar_test";
process.env.APP_SECRET = "test-secret-0123456789abcdef";
process.env.SHOP_ORIGIN = "http://shop.test";
process.env.CHECKOUT_ORIGIN = "http://checkout.test";
