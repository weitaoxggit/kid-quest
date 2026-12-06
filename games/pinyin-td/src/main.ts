const params = new URLSearchParams(location.search);

if (params.has('legacy')) {
  void import('./ui/design.css')
    .then(() => import('./app/KidQuestApp'))
    .then(({ KidQuestApp }) => {
      document.body.classList.add('mode-legacy');
      const app = new KidQuestApp();
      app.start();
      (window as unknown as { __kidQuestApp: InstanceType<typeof KidQuestApp> }).__kidQuestApp = app;
    });
} else if (params.has('kid')) {
  void import('./kid/kid.css')
    .then(() => import('./kid/main'))
    .then(({ startKid }) => startKid());
} else {
  void import('./quest/main').then(({ startQuest }) => startQuest());
}
