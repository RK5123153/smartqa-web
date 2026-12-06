/// <reference types="vite/client" />

// 解决 TS 报错：找不到模块 "@/views/xxx.vue" 或其相应的类型声明。
// 告诉 TypeScript 所有以 .vue 结尾的文件都是 Vue 组件。
declare module '*.vue' {
  import { Component } from 'vue'
  const component: Component
  export default component
}
