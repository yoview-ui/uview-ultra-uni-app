import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const generator = path.join(root, 'scripts', 'sync-demo-pages.mjs')

test('generated Vue pages resolve local component imports without changing displayed .uvue text', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultra-demo-imports-'))
    const target = path.join(temp, 'target')
    const source = path.join(temp, 'source')
    const scripts = path.join(target, 'scripts')
    const pages = path.join(source, 'pages', 'example')
    try {
        fs.mkdirSync(scripts, { recursive: true })
        fs.mkdirSync(pages, { recursive: true })
        fs.copyFileSync(generator, path.join(scripts, 'sync-demo-pages.mjs'))
        fs.writeFileSync(path.join(pages, 'child.uvue'), '<template><text>child</text></template>\n')
        fs.writeFileSync(path.join(pages, 'parent.uvue'), `<template><view><Child /><text>Documentation: child.uvue</text></view></template>
<script setup lang="uts">
import Child from './child.uvue'
import AliasChild from '@/pages/example/child.uvue'
const exampleName = 'child.uvue'
</script>
`)
        execFileSync(process.execPath, [path.join(scripts, 'sync-demo-pages.mjs'), '--source', source], { stdio: 'pipe' })
        const page = fs.readFileSync(path.join(target, 'src', 'pages', 'example', 'parent.vue'), 'utf8')
        const imports = [...page.matchAll(/from\s+(['"])([^'"]+)\1/g)].map(match => match[2])
        assert.deepEqual(imports, ['./child.vue', '@/pages/example/child.vue'])
        for (const specifier of imports) {
            const resolved = specifier.startsWith('@/')
                ? path.join(target, 'src', specifier.slice(2))
                : path.resolve(target, 'src', 'pages', 'example', specifier)
            assert.ok(fs.existsSync(resolved), `generated component import is missing: ${specifier}`)
        }
        assert.ok(page.includes('Documentation: child.uvue'))
        assert.ok(page.includes("const exampleName = 'child.uvue'"))
    } finally {
        fs.rmSync(temp, { recursive: true, force: true })
    }
})

test('generated UTS string access works with Vue3 plain objects', () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ultra-demo-getters-'))
    const target = path.join(temp, 'target')
    const source = path.join(temp, 'source')
    const scripts = path.join(target, 'scripts')
    const pages = path.join(source, 'pages', 'example')
    try {
        fs.mkdirSync(scripts, { recursive: true })
        fs.mkdirSync(pages, { recursive: true })
        fs.copyFileSync(generator, path.join(scripts, 'sync-demo-pages.mjs'))
        fs.writeFileSync(path.join(pages, 'getter.uvue'), `<template><text>getString example</text></template>
<script setup lang="uts">
function readMode(data) { return data.getString('mode') }
function readTheme(state) { return state.value.getString('--theme') }
</script>
`)
        execFileSync(process.execPath, [path.join(scripts, 'sync-demo-pages.mjs'), '--source', source], { stdio: 'pipe' })
        const page = fs.readFileSync(path.join(target, 'src', 'pages', 'example', 'getter.vue'), 'utf8')
        const script = page.match(/<script setup[^>]*>([\s\S]*?)<\/script>/)[1]
        const { readMode, readTheme } = new Function(script + '\nreturn { readMode, readTheme }')()
        assert.equal(readMode({ mode: 'center' }), 'center')
        assert.equal(readMode({}), null)
        assert.equal(readMode({ mode: 10 }), null)
        assert.equal(readTheme({ value: { '--theme': 'dark' } }), 'dark')
    } finally {
        fs.rmSync(temp, { recursive: true, force: true })
    }
})
