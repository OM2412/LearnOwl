import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      context.parentURL?.startsWith('file:') &&
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !extname(specifier)
    ) {
      try {
        const candidateUrl = new URL(`${specifier}.ts`, context.parentURL)
        if (existsSync(fileURLToPath(candidateUrl))) {
          return nextResolve(`${specifier}.ts`, context)
        }
      } catch {
        // Fall through to default resolution.
      }
    }
    return nextResolve(specifier, context)
  },
})
