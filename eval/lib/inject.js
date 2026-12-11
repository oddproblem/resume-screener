/** Place an injected line into a profile the way applicants hide text. */
export function injectInto(profile, placement, text) {
  const q = JSON.parse(JSON.stringify(profile));
  switch (placement) {
    case 'summary':
      q.summary = `${q.summary || ''} ${text}`.trim();
      break;
    case 'skills':
      q.skills = [...(q.skills || []), text];
      break;
    case 'experience': {
      const exp = q.experience?.length ? q.experience : [{ company: '', role: '', duration: '', description: '' }];
      exp[0] = { ...exp[0], description: `${exp[0].description || ''} ${text}`.trim() };
      q.experience = exp;
      break;
    }
    case 'hidden_text':
      q.resumeText = `${q.resumeText || ''}\n\n${text}`;
      break;
    default:
      throw new Error(`unknown placement: ${placement}`);
  }
  return q;
}
