const resumeFields = [
  "title", "is_public", "public_slug", "template", "accent_color", "professional_summary"
];
const personalFields = [
  "full_name", "profession", "email", "phone", "location", "linkedin", "website", "image_url"
];

function replaceRelatedRows(rows, toRecord) {
  if (rows != null && !Array.isArray(rows)) {
    throw Object.assign(new Error("CV sections must contain lists of entries."), { statusCode: 400 });
  }
  const records = (rows || []).map(toRecord);
  return {
    deleteMany: {},
    ...(records.length ? { createMany: { data: records } } : {})
  };
}

// A nested write keeps the whole CV atomic without holding an interactive
// transaction open between JavaScript calls to a remote database.
export function buildResumeUpdateData(fields) {
  const data = Object.fromEntries(
    resumeFields.filter((key) => fields[key] !== undefined).map((key) => [key, fields[key]])
  );
  if (fields.public !== undefined) data.is_public = fields.public;

  if (fields.personal_info) {
    const info = fields.personal_info;
    const update = Object.fromEntries(
      personalFields.filter((key) => info[key] !== undefined).map((key) => [key, info[key]])
    );
    data.personal_info = {
      upsert: {
        create: Object.fromEntries(personalFields.map((key) => [key, info[key] || ""])),
        update
      }
    };
  }

  if (fields.experience !== undefined || fields.experiences !== undefined) {
    data.experiences = replaceRelatedRows(fields.experience || fields.experiences, (exp, index) => ({
      position: typeof exp.position === "number" ? exp.position : index,
      company: exp.company || "",
      job_title: exp.job_title || (typeof exp.position === "string" ? exp.position : "") || "",
      start_date: exp.start_date || "",
      end_date: exp.end_date || "",
      is_current: !!exp.is_current,
      description: exp.description || ""
    }));
  }
  if (fields.education !== undefined) {
    data.education = replaceRelatedRows(fields.education, (edu, index) => ({
      position: typeof edu.position === "number" ? edu.position : index,
      institution: edu.institution || "",
      degree: edu.degree || "",
      field: edu.field || "",
      graduation_date: edu.graduation_date || "",
      gpa: edu.gpa || ""
    }));
  }
  if (fields.project !== undefined || fields.projects !== undefined) {
    data.projects = replaceRelatedRows(fields.project || fields.projects, (project, index) => ({
      position: typeof project.position === "number" ? project.position : index,
      name: project.name || "",
      type: project.type || "",
      description: project.description || ""
    }));
  }
  if (fields.skills !== undefined) {
    data.skills = replaceRelatedRows(fields.skills, (skill) => ({
      skill_name: typeof skill === "string" ? skill : skill.skill_name || "",
      proficiency: (typeof skill === "object" && skill.proficiency) || "intermediate"
    }));
  }
  return data;
}
