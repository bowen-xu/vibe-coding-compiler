import { watch } from 'node:fs';
import { createServer } from 'node:http';
                                                                         
import { resolve } from 'node:path';
import {
  compileWorkspace,
  computeCompilationPlan,
  computeImpact,
  sliceAlgorithmContext,
} from '../core/index.mjs';
import { renderWebUiHtml } from './ui.mjs';

                               
                  
                
                
                  
                       
 

                                   
                 
              
               
                             
 

                                   
                     
                      
               
 

export function createWebRouteResolver(options                                      ) {
  const absRoot = resolve(options.rootDir);
  const audit = options.audit === true;
  const html = renderWebUiHtml();

  const currentSnapshot = () => {
    const result = compileWorkspace(absRoot, { audit });
    const plan = computeCompilationPlan(result.graph);
    return {
      ok: result.ok,
      graph: result.graph,
      diagnostics: result.diagnostics,
      audit: result.audit ?? null,
      status: result.status ?? null,
      plan,
    };
  };

  return (rawUrl        )                   => {
    const url = new URL(rawUrl, 'http://127.0.0.1');

    if (url.pathname === '/' || url.pathname === '/index.html') {
      return { statusCode: 200, contentType: 'text/html; charset=utf-8', body: html };
    }

    if (url.pathname === '/api/graph') {
      return {
        statusCode: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(currentSnapshot()),
      };
    }

    if (url.pathname === '/api/slice') {
      const id = url.searchParams.get('id') ?? '';
      const incremental = url.searchParams.get('incremental') === '1';
      const snap = currentSnapshot();
      const slice = sliceAlgorithmContext(snap.graph, id, { incremental });
      if (!slice) {
        return {
          statusCode: 404,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: `Algorithm "${id}" not found` }),
        };
      }
      return {
        statusCode: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(slice),
      };
    }

    if (url.pathname === '/api/impact') {
      const id = url.searchParams.get('id') ?? '';
      const snap = currentSnapshot();
      const impact = computeImpact(snap.graph, id);
      if (!impact) {
        return {
          statusCode: 404,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ error: `Node "${id}" not found` }),
        };
      }
      return {
        statusCode: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(impact),
      };
    }

    return {
      statusCode: 404,
      contentType: 'application/json; charset=utf-8',
      body: JSON.stringify({ error: 'Not found' }),
    };
  };
}

export async function startWebServer(options              )                            {
  const absRoot = resolve(options.rootDir);
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 4173;
  const audit = options.audit === true;
  const sseClients = new Set                ();
  const resolveRoute = createWebRouteResolver({ rootDir: absRoot, audit });

  let watcher                                  = null;
  let debounceTimer                                       = null;

  if (options.watchFiles !== false) {
    try {
      watcher = watch(absRoot, { recursive: true }, (_event, filename) => {
        if (!filename) return;
        const normalized = String(filename);
        if (
          normalized.includes('node_modules') ||
          normalized.includes('.git') ||
          normalized.includes('dist')
        ) {
          return;
        }
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          for (const client of sseClients) {
            client.write(`data: ${JSON.stringify({ type: 'reload', file: normalized })}\n\n`);
          }
        }, 120);
      });
    } catch {
      // Recursive fs.watch may not be supported on all filesystems; gracefully skip live watch.
    }
  }

  const server = createServer((req                 , res                ) => {
    const rawUrl = req.url ?? '/';
    const url = new URL(rawUrl, `http://${host}:${port}`);

    if (url.pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      sseClients.add(res);
      req.on('close', () => {
        sseClients.delete(res);
      });
      return;
    }

    const handled = resolveRoute(rawUrl);
    res.writeHead(handled.statusCode, {
      'Content-Type': handled.contentType,
      'Cache-Control': 'no-cache',
    });
    res.end(handled.body);
  });

  await new Promise      ((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(port, host, () => resolveListen());
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;

  return {
    server,
    port: actualPort,
    url: `http://${host}:${actualPort}`,
    close: async () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      watcher?.close();
      for (const client of sseClients) client.end();
      sseClients.clear();
      await new Promise      ((resolveClose) => server.close(() => resolveClose()));
    },
  };
}
