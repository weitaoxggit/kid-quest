export function startKidQuestV5(): void {
  const root = document.getElementById('kid-root');
  if (!root) throw new Error('Missing #kid-root');
  root.textContent = 'Kid-Quest v5 loading...';
}
