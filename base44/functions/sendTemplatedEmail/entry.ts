import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Replaces {{variable}} placeholders in subject + html_body
function applyVars(str, vars) {
  return str.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] ?? `{{${key}}}`);
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { template_key, to, vars = {} } = await req.json();

    if (!template_key || !to) {
      return Response.json({ error: 'template_key and to are required' }, { status: 400 });
    }

    // Load saved template override first, fall back to nothing (caller must seed defaults)
    const templates = await base44.asServiceRole.entities.EmailTemplate.filter({ key: template_key });
    const tpl = templates[0];

    if (!tpl) {
      return Response.json({ error: `Template "${template_key}" not found. Save it from the Admin > Communications tab first.` }, { status: 404 });
    }

    const subject = applyVars(tpl.subject, vars);
    const body = applyVars(tpl.html_body, vars);

    await base44.asServiceRole.integrations.Core.SendEmail({ to, subject, body });

    return Response.json({ success: true, subject });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});