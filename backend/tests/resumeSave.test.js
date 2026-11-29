import assert from "node:assert/strict";
import { after, test } from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

// These tests never contact ImageKit or the database.
const previousKey = process.env.IMAGEKIT_PRIVATE_KEY;
process.env.IMAGEKIT_PRIVATE_KEY = "private_test";
const { default: prisma } = await import("../db/prisma.js");
const { imageKit } = await import("../config/imageKit.js");
const { updateResume } = await import("../controllers/resumeController.js");
const { resumeRouter } = await import("../routes/resumeRoute.js");
const { protect } = await import("../middleware/authMiddleware.js");

const resumeId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const photoUrl = "https://ik.imagekit.io/test/user-resume/test.jpg";
const photo = "data:image/png;base64,iVBORw0KGgo=";

after(async () => {
  if (previousKey === undefined) delete process.env.IMAGEKIT_PRIVATE_KEY;
  else process.env.IMAGEKIT_PRIVATE_KEY = previousKey;
  await prisma.$disconnect();
});

// Prisma delegates expose proxy methods rather than own property descriptors.
function mockMethod(t, target, name, implementation) {
  const original = target[name];
  const mocked = t.mock.fn(implementation);
  target[name] = mocked;
  t.after(() => { target[name] = original; });
  return mocked;
}

function setup(t, { owned = true, uploadError, saveError } = {}) {
  const calls = [];
  const find = mockMethod(t, prisma.resume, "findFirst", async () => {
    calls.push("ownership");
    return owned ? { id: resumeId } : null;
  });
  const save = mockMethod(t, prisma.resume, "update", async ({ data }) => {
    calls.push("save");
    if (saveError) throw saveError;
    return { id: resumeId, personal_info: data.personal_info?.upsert.update };
  });
  const transaction = mockMethod(t, prisma, "$transaction", () => {
    throw new Error("Save must not open an interactive transaction");
  });
  const upload = mockMethod(t, imageKit.files, "upload", async ({ file }) => {
    calls.push("upload");
    if (typeof file !== "string") {
      for await (const chunk of file) assert.ok(chunk.length);
    }
    if (uploadError) throw uploadError;
    return { url: photoUrl, fileId: "new-test-photo" };
  });
  const remove = mockMethod(t, imageKit.files, "delete", async () => {});
  const request = (data, extra = {}) => ({
    userId,
    body: { resumeId, resumeData: JSON.stringify(data) },
    ...extra
  });
  const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  });
  return { calls, find, save, transaction, upload, remove, request, response };
}

test("Save persists the whole CV in one owner-scoped atomic write", async (t) => {
  const s = setup(t);
  const res = s.response();
  await updateResume(s.request({
    title: "My CV\u0000",
    personal_info: { full_name: "Test Candidate", image_url: photoUrl },
    experience: [{ position: "Developer", company: "Test Company" }],
    education: [{ institution: "Test University" }],
    project: [{ name: "Test Project" }],
    skills: ["JavaScript"]
  }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(s.save.mock.callCount(), 1);
  assert.equal(s.transaction.mock.callCount(), 0);
  assert.equal(s.upload.mock.callCount(), 0);
  const query = s.save.mock.calls[0].arguments[0];
  assert.deepEqual(query.where, { id: resumeId, user_id: userId });
  assert.deepEqual(s.find.mock.calls[0].arguments[0].select, { id: true });
  assert.equal(query.data.title, "My CV");
  assert.equal(query.data.experiences.createMany.data[0].job_title, "Developer");
  assert.equal(query.data.experiences.createMany.data[0].position, 0);
  for (const relation of ["experiences", "education", "projects", "skills"]) {
    assert.deepEqual(query.data[relation].deleteMany, {});
    assert.equal(query.data[relation].createMany.data.length, 1);
  }
});

test("a visibility-only save preserves all omitted CV sections", async (t) => {
  const s = setup(t);
  const res = s.response();
  await updateResume(s.request({ is_public: true }), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(s.save.mock.calls[0].arguments[0].data, { is_public: true });
});

test("explicitly clearing a section removes its entries without an empty createMany", async (t) => {
  const s = setup(t);
  const res = s.response();
  await updateResume(s.request({ experience: [], education: [], project: [], skills: [] }), res);
  assert.equal(res.statusCode, 200);
  for (const relation of ["experiences", "education", "projects", "skills"]) {
    assert.deepEqual(s.save.mock.calls[0].arguments[0].data[relation], { deleteMany: {} });
  }
});

test("photo picker data URLs upload before saving and only the cloud URL is persisted", async (t) => {
  const s = setup(t);
  const res = s.response();
  await updateResume(s.request({ personal_info: { image_url: photo } }), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(s.calls, ["ownership", "upload", "save"]);
  assert.equal(s.upload.mock.calls[0].arguments[0].file, photo);
  assert.equal(s.upload.mock.calls[0].arguments[0].useUniqueFileName, true);
  assert.equal(res.body.resume.personal_info.image_url, photoUrl);
  assert.ok(!JSON.stringify(s.save.mock.calls[0].arguments[0].data).includes("base64"));
  assert.equal(s.remove.mock.callCount(), 0);
});

test("background removal is requested only when enabled", async (t) => {
  const s = setup(t);
  const req = s.request({ personal_info: { image_url: photo } });
  req.body.removeBackground = "yes";
  await updateResume(req, s.response());
  assert.match(s.upload.mock.calls[0].arguments[0].transformation.pre, /e-bgremove/);
});

test("an ImageKit failure leaves the existing CV untouched", async (t) => {
  const s = setup(t, { uploadError: new Error("network unavailable") });
  const res = s.response();
  await updateResume(s.request({ personal_info: { image_url: photo } }), res);
  assert.equal(res.statusCode, 502);
  assert.equal(s.save.mock.callCount(), 0);
  assert.match(res.body.message, /not saved/);
});

test("a failed database save removes only the new photo and returns a readable error", async (t) => {
  const s = setup(t, { saveError: Object.assign(new Error("private database details"), { code: "P2028" }) });
  const res = s.response();
  await updateResume(s.request({ personal_info: { image_url: photo } }), res);
  assert.equal(res.statusCode, 503);
  assert.equal(s.remove.mock.calls[0].arguments[0], "new-test-photo");
  assert.equal(s.remove.mock.calls[0].arguments[1].maxRetries, 0);
  assert.ok(!res.body.message.includes("private database details"));
});

test("unauthorized CV updates cannot upload photos or write data", async (t) => {
  const s = setup(t, { owned: false });
  const res = s.response();
  await updateResume(s.request({ personal_info: { image_url: photo } }), res);
  assert.equal(res.statusCode, 404);
  assert.equal(s.upload.mock.callCount(), 0);
  assert.equal(s.save.mock.callCount(), 0);
});

test("unsupported inline images are rejected without saving", async (t) => {
  const s = setup(t);
  const res = s.response();
  await updateResume(s.request({ personal_info: { image_url: "data:image/svg+xml;base64,PHN2Zz4=" } }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(s.upload.mock.callCount(), 0);
  assert.equal(s.save.mock.callCount(), 0);
});

test("multipart uploads still work and their temporary files are removed", async (t) => {
  const s = setup(t);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "careerly-photo-test-"));
  const photoPath = path.join(dir, "photo.jpg");
  await fs.writeFile(photoPath, "test image bytes");
  t.after(() => fs.rmdir(dir));
  const res = s.response();
  await updateResume(s.request({ personal_info: {} }, { file: { path: photoPath } }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.resume.personal_info.image_url, photoUrl);
  await assert.rejects(fs.access(photoPath), { code: "ENOENT" });
});

test("malformed CV JSON returns a readable validation error", async (t) => {
  const s = setup(t);
  const res = s.response();
  await updateResume(s.request({}, { body: { resumeId, resumeData: "{invalid" } }), res);
  assert.equal(res.statusCode, 400);
  assert.equal(s.save.mock.callCount(), 0);
});

test("authentication runs before multipart files are written", () => {
  const route = resumeRouter.stack.find((layer) => layer.route?.path === "/update");
  assert.equal(route.route.stack[0].handle, protect);
});
