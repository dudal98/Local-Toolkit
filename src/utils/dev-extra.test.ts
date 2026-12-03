import { describe, expect, it } from 'vitest';
import { analyzeAddress, buildQueryString, buildUtmLink, curlToAxios, curlToFetch, curlToPython, EMPTY_UTM, parseCurl, replaceQuery, shellSplit, stripTracking } from './web-dev';
import { applySymbolicMode, chmodToAssignment, chmodToOctal, chmodToSymbolic, describeCron, nextCronRuns, parseChmod, parseCron } from './unix';
import { compressIPv6, expandIPv6, ipv4InCidr, maskToPrefix, parseCidr4, parseCidr6, parseIPv6, rangeToCidrs, splitSubnet4, subnet4, subnet6 } from './netcalc';
import { bumpSemver, compareSemver, formatSemver, maxSatisfying, parseRange, parseSemver, satisfies, sortVersions } from './semver';

describe('endereços e UTM', () => {
  it('separa as partes e decodifica parâmetros', () => {
    const a = analyzeAddress('https://ana:s%40nha@loja.exemplo.com:8443/produtos/caf%C3%A9?q=a+b&cor=azul&cor=verde#topo');
    expect(a.hostname).toBe('loja.exemplo.com');
    expect(a.port).toBe('8443');
    expect(a.password).toBe('s@nha');
    expect(a.segments).toEqual(['produtos', 'café']);
    expect(a.params).toEqual([
      ['q', 'a b'],
      ['cor', 'azul'],
      ['cor', 'verde'],
    ]);
    expect(a.hash).toBe('#topo');
  });
  it('assume HTTPS e porta padrão', () => {
    const a = analyzeAddress('exemplo.com/a');
    expect(a.protocol).toBe('https:');
    expect(a.effectivePort).toBe('443');
    expect(() => analyzeAddress('http://')).toThrow();
  });
  it('monta query e troca parâmetros', () => {
    expect(buildQueryString([['a', '1 2'], ['', 'x'], ['b', 'ç']])).toBe('a=1+2&b=%C3%A7');
    expect(replaceQuery('https://exemplo.com/p?x=1#h', [['y', '2']])).toBe('https://exemplo.com/p?y=2#h');
  });
  it('UTM preserva os demais parâmetros e remove os vazios', () => {
    const link = buildUtmLink('https://exemplo.com/?ref=1&utm_term=velho', { ...EMPTY_UTM, source: 'newsletter', medium: 'email', campaign: 'black friday' });
    expect(link).toBe('https://exemplo.com/?ref=1&utm_source=newsletter&utm_medium=email&utm_campaign=black+friday');
  });
  it('remove rastreadores', () => {
    const r = stripTracking('https://exemplo.com/?id=5&utm_source=x&fbclid=abc&gclid=1');
    expect(r.href).toBe('https://exemplo.com/?id=5');
    expect(r.removed).toEqual(['utm_source', 'fbclid', 'gclid']);
  });
});

describe('cURL', () => {
  it('divide como o shell', () => {
    expect(shellSplit(`curl -H 'A: b c' "x\\"y" a\\ b \\\n --data $'l1\\nl2'`)).toEqual(['curl', '-H', 'A: b c', 'x"y', 'a b', '--data', 'l1\nl2']);
    expect(() => shellSplit("curl 'aberto")).toThrow();
  });
  it('POST JSON com cabeçalhos', () => {
    const r = parseCurl(`curl -sSL -X POST 'https://api.exemplo.com/v1/itens' -H 'Content-Type: application/json' -H 'Authorization: Bearer abc' -d '{"nome":"Café","ativo":true,"tags":[1,null]}'`);
    expect(r.method).toBe('POST');
    expect(r.address).toBe('https://api.exemplo.com/v1/itens');
    expect(r.headers).toEqual([
      ['Content-Type', 'application/json'],
      ['Authorization', 'Bearer abc'],
    ]);
    expect(r.notes.some((n) => n.includes('-L'))).toBe(true);
    const js = curlToFetch(r);
    expect(js).toMatch(/^const response = await \w+\('https:\/\/api\.exemplo\.com\/v1\/itens', \{/);
    expect(js).toContain("method: 'POST'");
    expect(js).toContain('body: JSON.stringify({');
    expect(js).toContain('"nome": "Café"');
    expect(js).toContain('const data = await response.json();');
    const ax = curlToAxios(r);
    expect(ax).toContain("method: 'post'");
    expect(ax).toContain('data: {');
    const py = curlToPython(r);
    expect(py).toContain('json=payload');
    expect(py).toContain("'ativo': True");
    expect(py).toContain('None');
    expect(py).toContain('requests.post(');
    expect(py).not.toContain("'Content-Type'");
  });
  it('dados de formulário, usuário e GET com -G', () => {
    const r = parseCurl('curl -u ana:senha -G --data-urlencode "q=café com leite" -d n=2 exemplo.com/busca');
    expect(r.method).toBe('GET');
    expect(r.address).toBe('http://exemplo.com/busca?q=caf%C3%A9%20com%20leite&n=2');
    expect(r.body).toBeNull();
    expect(r.headers[0]).toEqual(['Authorization', `Basic ${btoa('ana:senha')}`]);
  });
  it('multipart com arquivo', () => {
    const r = parseCurl(`curl -F 'nome=Ana' -F 'foto=@/tmp/a.png;type=image/png' https://exemplo.com/up`);
    expect(r.method).toBe('POST');
    expect(r.form).toEqual([
      { name: 'nome', value: 'Ana', file: false },
      { name: 'foto', value: '/tmp/a.png', file: true },
    ]);
    expect(curlToFetch(r)).toContain("form.append('foto', arquivo)");
    expect(curlToPython(r)).toContain("open('/tmp/a.png', 'rb')");
  });
  it('--json, -XPUT colado e erros', () => {
    const r = parseCurl(`curl -XPUT --json '{"a":1}' https://exemplo.com`);
    expect(r.method).toBe('PUT');
    expect(r.headers.map((h) => h[0])).toEqual(['Content-Type', 'Accept']);
    expect(() => parseCurl('curl -H')).toThrow();
    expect(() => parseCurl('curl -s')).toThrow(/endereço/);
  });
  it('GET simples sem opções', () => {
    const js = curlToFetch(parseCurl('curl https://exemplo.com/a'));
    expect(js.split('\n')[0]).toMatch(/^const response = await \w+\('https:\/\/exemplo\.com\/a'\);$/);
    expect(js).toContain('response.text()');
  });
});

describe('cron', () => {
  it('expande campos com passos, intervalos e nomes', () => {
    const s = parseCron('*/15 9-17 * JAN,jul MON-FRI');
    expect(s.minutes).toEqual([0, 15, 30, 45]);
    expect(s.hours).toHaveLength(9);
    expect(s.months).toEqual([1, 7]);
    expect(s.weekdays).toEqual([1, 2, 3, 4, 5]);
    expect(parseCron('0 0 * * 7').weekdays).toEqual([0]);
    expect(parseCron('@daily').fields).toEqual(['0', '0', '*', '*', '*']);
  });
  it('recusa expressões inválidas', () => {
    expect(() => parseCron('* * *')).toThrow(/5 campos/);
    expect(() => parseCron('60 * * * *')).toThrow(/minuto/);
    expect(() => parseCron('*/0 * * * *')).toThrow(/Passo/);
    expect(() => parseCron('@reboot')).toThrow();
  });
  it('descreve em português', () => {
    expect(describeCron('30 9 * * 1-5')).toBe('Às 09:30, de segunda a sexta.');
    expect(describeCron('0 9,18 * * *')).toBe('Às 09:00 e 18:00.');
    expect(describeCron('*/5 * * * *')).toBe('A cada 5 minutos.');
    expect(describeCron('0 0 1 * *')).toBe('Às 00:00, no dia 1.');
    expect(describeCron('*/30 9-17 * * 1-5')).toBe('A cada 30 minutos, das 09:00 às 17:59, de segunda a sexta.');
    expect(describeCron('0 * * 1,7 0')).toBe('No minuto 0 de cada hora, aos domingos, em janeiro e julho.');
  });
  it('calcula as próximas execuções', () => {
    const from = new Date(2026, 11, 2, 10, 7); // quarta, 02/12/2026 10:07
    const runs = nextCronRuns('0 9 * * 1-5', from, 3);
    expect(runs.map((d) => [d.getDate(), d.getHours(), d.getMinutes()])).toEqual([
      [3, 9, 0],
      [4, 9, 0],
      [7, 9, 0],
    ]);
    expect(nextCronRuns('*/20 * * * *', from, 2).map((d) => d.getMinutes())).toEqual([20, 40]);
    // Dia do mês OU dia da semana quando ambos são restritos.
    const both = nextCronRuns('0 0 13 * 5', new Date(2026, 0, 1), 3).map((d) => d.getDate());
    expect(both).toEqual([2, 9, 13]);
    expect(nextCronRuns('0 0 29 2 *', new Date(2026, 0, 1), 1)[0].getFullYear()).toBe(2028);
  });
});

describe('chmod', () => {
  it('converte entre octal e simbólico', () => {
    const s = parseChmod('755');
    expect(chmodToSymbolic(s)).toBe('rwxr-xr-x');
    expect(chmodToAssignment(s)).toBe('u=rwx,g=rx,o=rx');
    expect(chmodToOctal(parseChmod('-rw-r--r--'))).toBe('644');
    expect(chmodToSymbolic(parseChmod('4755'))).toBe('rwsr-xr-x');
    expect(chmodToSymbolic(parseChmod('1777'))).toBe('rwxrwxrwt');
    expect(chmodToOctal(parseChmod('rwSr-sr-T'))).toBe('7654');
    expect(() => parseChmod('999')).toThrow();
  });
  it('aplica modos simbólicos', () => {
    expect(chmodToOctal(applySymbolicMode(parseChmod('644'), 'u+x,go-r'))).toBe('700');
    expect(chmodToOctal(applySymbolicMode(parseChmod('000'), 'a=r'))).toBe('444');
    expect(chmodToOctal(applySymbolicMode(parseChmod('755'), '+t'))).toBe('1755');
    expect(() => applySymbolicMode(parseChmod('755'), 'z+x')).toThrow();
  });
});

describe('sub-redes', () => {
  it('IPv4 /24 e máscara', () => {
    const { ip, prefix } = parseCidr4('192.168.10.77/24');
    const s = subnet4(ip, prefix);
    expect(s).toMatchObject({ network: '192.168.10.0', broadcast: '192.168.10.255', mask: '255.255.255.0', wildcard: '0.0.0.255', firstHost: '192.168.10.1', lastHost: '192.168.10.254', usableHosts: 254, ipClass: 'C', kind: 'Privado (RFC 1918)', reverseZone: '10.168.192.in-addr.arpa' });
    expect(parseCidr4('10.1.2.3 255.255.240.0').prefix).toBe(20);
    expect(() => maskToPrefix('255.0.255.0')).toThrow(/contígua/);
  });
  it('casos de borda /31, /32 e /0', () => {
    expect(subnet4(parseCidr4('10.0.0.1/31').ip, 31)).toMatchObject({ firstHost: '10.0.0.0', lastHost: '10.0.0.1', usableHosts: 2 });
    expect(subnet4(parseCidr4('8.8.8.8').ip, 32)).toMatchObject({ usableHosts: 1, kind: 'Público' });
    expect(subnet4(0, 0)).toMatchObject({ mask: '0.0.0.0', broadcast: '255.255.255.255', totalAddresses: 4294967296 });
  });
  it('divide e converte intervalos', () => {
    expect(splitSubnet4(parseCidr4('10.0.0.0/24').ip, 24, 26).subnets).toEqual(['10.0.0.0/26', '10.0.0.64/26', '10.0.0.128/26', '10.0.0.192/26']);
    expect(rangeToCidrs('10.0.0.5', '10.0.0.20')).toEqual(['10.0.0.5/32', '10.0.0.6/31', '10.0.0.8/29', '10.0.0.16/30', '10.0.0.20/32']);
    expect(rangeToCidrs('0.0.0.0', '255.255.255.255')).toEqual(['0.0.0.0/0']);
    expect(ipv4InCidr('172.20.1.1', '172.16.0.0/12')).toBe(true);
    expect(ipv4InCidr('172.32.0.1', '172.16.0.0/12')).toBe(false);
  });
  it('IPv6: expandir, comprimir (RFC 5952) e sub-rede', () => {
    const n = parseIPv6('2001:DB8:0:0:1:0:0:1');
    expect(compressIPv6(n)).toBe('2001:db8::1:0:0:1');
    expect(expandIPv6(parseIPv6('::1'))).toBe('0000:0000:0000:0000:0000:0000:0000:0001');
    expect(compressIPv6(parseIPv6('2001:db8:0:1:1:1:1:1'))).toBe('2001:db8:0:1:1:1:1:1');
    expect(compressIPv6(parseIPv6('::ffff:192.0.2.1'))).toBe('::ffff:c000:201');
    expect(() => parseIPv6('1::2::3')).toThrow();
    expect(() => parseIPv6('1:2:3')).toThrow();
    const { ip, prefix } = parseCidr6('2001:db8:abcd:12::99/64');
    const s = subnet6(ip, prefix);
    expect(s.network).toBe('2001:db8:abcd:12::/64');
    expect(s.lastAddress).toBe('2001:db8:abcd:12:ffff:ffff:ffff:ffff');
    expect(s.totalPower).toBe('2^64');
    expect(s.kind).toBe('Documentação (exemplos)');
    expect(s.reverseZone).toBe('2.1.0.0.d.c.b.a.8.b.d.0.1.0.0.2.ip6.arpa');
    expect(subnet6(parseIPv6('fe80::1%eth0'), 128).kind).toBe('Link-local');
  });
});

describe('SemVer', () => {
  it('lê e compara seguindo a especificação', () => {
    expect(parseSemver('v1.2.3-beta.1+build.5')).toEqual({ major: 1, minor: 2, patch: 3, prerelease: ['beta', 1], build: ['build', '5'] });
    expect(parseSemver('1.2')).toBeNull();
    expect(parseSemver('01.2.3')).toBeNull();
    const order = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0'];
    for (let i = 1; i < order.length; i++) expect(compareSemver(parseSemver(order[i - 1])!, parseSemver(order[i])!)).toBe(-1);
    expect(compareSemver(parseSemver('1.0.0+a')!, parseSemver('1.0.0+b')!)).toBe(0);
  });
  it('ordena e separa inválidas', () => {
    expect(sortVersions(['2.0.0', '1.10.0', 'abc', '1.2.0', '1.2.0-rc.1'])).toEqual({ sorted: ['1.2.0-rc.1', '1.2.0', '1.10.0', '2.0.0'], invalid: ['abc'] });
  });
  it('incrementa', () => {
    const b = (v: string, k: Parameters<typeof bumpSemver>[1], id?: string) => formatSemver(bumpSemver(parseSemver(v)!, k, id));
    expect(b('1.2.3', 'patch')).toBe('1.2.4');
    expect(b('1.2.3', 'minor')).toBe('1.3.0');
    expect(b('1.2.3', 'major')).toBe('2.0.0');
    expect(b('2.0.0-rc.1', 'major')).toBe('2.0.0');
    expect(b('1.2.3', 'preminor', 'beta')).toBe('1.3.0-beta.0');
    expect(b('1.3.0-beta.0', 'prerelease')).toBe('1.3.0-beta.1');
    expect(b('1.3.0-beta.4', 'prerelease', 'rc')).toBe('1.3.0-rc.0');
    expect(b('1.2.3', 'prerelease')).toBe('1.2.4-0');
  });
  it('expande faixas como o npm', () => {
    expect(parseRange('^1.2.3').normalized).toBe('>=1.2.3 <2.0.0-0');
    expect(parseRange('^0.2.3').normalized).toBe('>=0.2.3 <0.3.0-0');
    expect(parseRange('^0.0.3').normalized).toBe('>=0.0.3 <0.0.4-0');
    expect(parseRange('~1.2').normalized).toBe('>=1.2.0 <1.3.0-0');
    expect(parseRange('1.x || >=3').normalized).toBe('>=1.0.0 <2.0.0-0 || >=3.0.0');
    expect(parseRange('1.2.3 - 2.3').normalized).toBe('>=1.2.3 <2.4.0-0');
    expect(parseRange('>= 1.2 <=2').normalized).toBe('>=1.2.0 <3.0.0-0');
    expect(parseRange('*').normalized).toBe('>=0.0.0');
  });
  it('verifica se a versão satisfaz a faixa', () => {
    expect(satisfies('1.9.9', '^1.2.3')).toBe(true);
    expect(satisfies('2.0.0', '^1.2.3')).toBe(false);
    expect(satisfies('2.0.0-beta.1', '^1.2.3')).toBe(false);
    expect(satisfies('1.2.3-beta.4', '^1.2.3-beta.2')).toBe(true);
    expect(satisfies('1.2.4-beta.4', '^1.2.3-beta.2')).toBe(false);
    expect(satisfies('0.3.0', '^0.2.3')).toBe(false);
    expect(satisfies('1.5.0', '1.x || >=3')).toBe(true);
    expect(satisfies('2.5.0', '1.x || >=3')).toBe(false);
    expect(satisfies('2.3.9', '1.2.3 - 2.3')).toBe(true);
    expect(satisfies('1.2.3', '>1.2')).toBe(false);
    expect(maxSatisfying(['1.2.0', '1.4.2', '2.0.0', 'x'], '~1.4 || <1.3')).toBe('1.4.2');
    expect(() => satisfies('1.2', '*')).toThrow();
  });
});
