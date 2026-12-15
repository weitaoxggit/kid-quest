const params = new URLSearchParams(location.search);

if (params.has('v3')) {
  void import('./v3/main').then(({ startKidQuestV3 }) => startKidQuestV3());
} else {
  void import('./v5/main').then(({ startKidQuestV5 }) => startKidQuestV5());
}
