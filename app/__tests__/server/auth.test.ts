import request from "supertest";
import app from "../../server/app";

afterEach(() => {
  delete process.env.SERVER_KEY;
});

describe("server key", () => {
  it("leaves the API open while no key is set", async () => {
    expect((await request(app).get("/api/cookies")).status).toBe(200);
  });

  it.each([undefined, "wrong", "%"])("rejects the key %s", async (sent) => {
    process.env.SERVER_KEY = "s3cret";
    const pending = request(app).get("/api/cookies");
    const res = await (sent === undefined ? pending : pending.set("X-Api-Key", sent));
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ errorKey: "errors.serverKeyRequired" });
  });

  it("accepts the key, also percent-encoded and with characters a header can't carry", async () => {
    process.env.SERVER_KEY = " schlüssel 1 ";
    const res = await request(app).get("/api/cookies").set("X-Api-Key", encodeURIComponent("schlüssel 1"));
    expect(res.status).toBe(200);
  });

  it("keeps ping, preflight and download links open", async () => {
    process.env.SERVER_KEY = "s3cret";
    expect((await request(app).get("/api/ping")).status).toBe(200);
    expect((await request(app).options("/api/convert").set("Origin", "http://localhost:8081")).status).toBe(204);
    expect((await request(app).get("/api/download/not-an-id")).status).toBe(400);
  });
});
