import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import HelloWorld from './HelloWorld.vue'

describe('HelloWorld', () => {
  it('渲染标题', () => {
    const wrapper = mount(HelloWorld)
    expect(wrapper.find('h1').text()).toBe('Get started')
  })

  it('点击按钮递增计数', async () => {
    const wrapper = mount(HelloWorld)
    const button = wrapper.find('button.counter')
    expect(button.text()).toContain('0')
    await button.trigger('click')
    await button.trigger('click')
    expect(button.text()).toContain('2')
  })
})
