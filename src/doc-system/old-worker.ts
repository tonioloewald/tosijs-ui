/*
Until 1.23, `importResolver` installed a service worker. A reader who had it keeps it, and it goes on
answering every request under `/lib/` of that site, so the page takes it out.
*/
export async function removeOldWorker(
  workers: Pick<ServiceWorkerContainer, 'getRegistrations'> | undefined
): Promise<void> {
  for (const worker of (await workers?.getRegistrations()) ?? [])
    if (worker.active?.scriptURL.endsWith('/import-resolver-worker.js'))
      await worker.unregister()
}

if (import.meta.inlineTest) {
  const { expect, test } = import.meta.inlineTest

  test('only the old worker goes', async () => {
    const gone: string[] = []
    const worker = (scriptURL: string) =>
      ({
        active: { scriptURL },
        unregister: async () => gone.push(scriptURL),
      }) as unknown as ServiceWorkerRegistration
    const old = 'https://a.example/docs/import-resolver-worker.js'
    await removeOldWorker({
      getRegistrations: async () => [
        worker('https://a.example/sw.js'),
        worker(old),
      ],
    })
    expect(gone).toEqual([old])
    await removeOldWorker(undefined)
  })
}
