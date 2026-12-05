// Both keyword browsing and relationship editing use the same vocabulary.
export const categories = fetch(new URL('./categories.json', import.meta.url)).then(response => {
  if (!response.ok) throw new Error('Keyword categories unavailable.');
  return response.json();
});
