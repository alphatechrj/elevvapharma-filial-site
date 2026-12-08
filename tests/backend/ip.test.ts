import { describe, expect, it } from 'vitest'
import { chaveDeIp } from '../../worker/ip'

describe('chaveDeIp: limite por IP não pode ser burlado trocando o final do IPv6', () => {
  it('IPv4 fica como está', () => expect(chaveDeIp('200.195.5.167')).toBe('200.195.5.167'))
  it('IPv6 vira o prefixo /64 (mesmo dono, endereços diferentes = mesma chave)', () => {
    const a = chaveDeIp('2804:14d:5c80:1234:aaaa:bbbb:cccc:dddd')
    const b = chaveDeIp('2804:14d:5c80:1234:1:2:3:4')
    expect(a).toBe('2804:014d:5c80:1234::/64')
    expect(b).toBe(a)
  })
  it('blocos /64 diferentes viram chaves diferentes', () => {
    expect(chaveDeIp('2804:14d:5c80:1234::1')).not.toBe(chaveDeIp('2804:14d:5c80:1235::1'))
  })
  it('entende "::" em qualquer posição', () => {
    expect(chaveDeIp('::1')).toBe('0000:0000:0000:0000::/64')
    expect(chaveDeIp('2001:db8::')).toBe('2001:0db8:0000:0000::/64')
    expect(chaveDeIp('2001:db8::8a2e:370:7334')).toBe('2001:0db8:0000:0000::/64')
    expect(chaveDeIp('2001:0db8:0:0:0:0:0:1')).toBe('2001:0db8:0000:0000::/64')
  })
  it('maiúsculas, espaços e zone id não mudam a chave', () => {
    expect(chaveDeIp(' 2001:DB8::1%eth0 ')).toBe(chaveDeIp('2001:db8::2'))
  })
  it('IPv4 dentro de IPv6 vale o IPv4', () => expect(chaveDeIp('::ffff:1.2.3.4')).toBe('1.2.3.4'))
  it('IPv4 no final de um IPv6 completo é entendido', () => expect(chaveDeIp('64:ff9b::1.2.3.4')).toBe('0064:ff9b:0000:0000::/64'))
  it('vazio continua vazio e formato inválido não quebra', () => {
    expect(chaveDeIp('')).toBe('')
    expect(chaveDeIp('1:2:3:4:5:6:7:8:9')).toBe('1:2:3:4:5:6:7:8:9')
    expect(chaveDeIp('a:b::c::d')).toBe('a:b::c::d')
  })
})
