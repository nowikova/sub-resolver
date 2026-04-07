const https = require('https');

const find = (obj, key) => {
    if (obj && obj[key] !== undefined) return obj[key];
    for (let i in obj) {
        if (obj[i] && typeof obj[i] === 'object') {
            let res = find(obj[i], key);
            if (res) return res;
        }
    }
    return null;
};

function getVlessLink(node) {
    const out = node.outbounds?.find(o => o.protocol === 'vless');
    if (!out) return null;

    const settings = out.settings?.vnext?.[0];
    const user = settings?.users?.[0];
    const stream = out.streamSettings;
    
    if (!settings || !user) return null;

    let url = `vless://${user.id}@${settings.address}:${settings.port}?`;
    const params = new URLSearchParams();

    params.set('encryption', user.encryption || 'none');
    params.set('type', stream?.network || 'tcp');
    params.set('security', stream?.security || 'none');

    if (user.flow) params.set('flow', user.flow);

    if (stream?.security === 'reality') {
        const r = stream.realitySettings;
        if (r?.serverName) params.set('sni', r.serverName);
        if (r?.fingerprint) params.set('fp', r.fingerprint);
        if (r?.publicKey) params.set('pbk', r.publicKey);
        if (r?.shortId) params.set('sid', r.shortId);
        if (r?.spiderX) params.set('spx', r.spiderX);
    } 
    // TLS ключи
    else if (stream?.security === 'tls') {
        const t = stream.tlsSettings;
        if (t?.serverName) params.set('sni', t.serverName);
        if (t?.fingerprint) params.set('fp', t.fingerprint);
        if (t?.alpn) params.set('alpn', Array.isArray(t.alpn) ? t.alpn.join(',') : t.alpn);
    }

    if (stream?.network === 'grpc') {
        params.set('serviceName', stream.grpcSettings?.serviceName || 'grpc');
        params.set('mode', stream.grpcSettings?.multiMode ? 'multi' : 'gun');
    } else if (stream?.network === 'ws') {
        params.set('path', stream.wsSettings?.path || '/');
        params.set('host', stream.wsSettings?.headers?.Host || '');
    }

    const remarks = encodeURIComponent(node.remarks || "VLESS_Node");
    return `${url}${params.toString()}#${remarks}`;
}

function getHy2(node) {
    const out = node.outbounds?.find(o => o.protocol === 'hysteria');
    if (!out) return null;
    const auth = out.streamSettings?.hysteriaSettings?.auth || out.settings?.auth;
    const addr = out.settings?.address;
    const port = out.settings?.port;
    const sni = out.streamSettings?.tlsSettings?.serverName || addr;
    const alpn = (out.streamSettings?.tlsSettings?.alpn || ["h3"]).join(',');
    return `hysteria2://${auth}@${addr}:${port}/?sni=${sni}&alpn=${alpn}#${encodeURIComponent(node.remarks || "Hy2")}`;
}

// Запуск с нужным User-Agent
const url = process.argv[2];
https.get(url, { headers: { 'User-Agent': 'v2rayNG/1.8.5' } }, (res) => {
    let body = '';
    res.on('data', d => body += d);
    res.on('end', () => {
        try {
            const nodes = JSON.parse(body);
            nodes.forEach((n, i) => {
                const link = getHy2(n) || getVlessLink(n);
                if (link) console.log(`\x1b[32m[${i+1}]\x1b[0m ${link}\n`);
            });
        } catch (e) { console.log("resolver | json error (no link?)"); }
    });
});
