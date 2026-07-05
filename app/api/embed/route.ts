import { NextResponse } from 'next/server';
import { pipeline, env } from '@xenova/transformers';

// 1. CRITICAL: Force the engine to use pure WebAssembly (WASM) instead of looking for local C++ native addons
env.allowLocalModels = false;
// For certain environments, we explicitly tell ONNX runtime not to load node-specific bindings
if (env.backends && env.backends.onnx) {
  env.backends.onnx.wasm.numThreads = 1;
}

let embeddingPipeline: any = null;

export async function POST(request: Request) {
  try {
    const { text } = await request.json();

    if (!text) {
      return NextResponse.json(
        { error: 'Text field is required' },
        { status: 400 }
      );
    }

    if (!embeddingPipeline) {
      // 2. Load the lightweight, highly accurate 384-dimension embedding model in WASM execution space
      embeddingPipeline = await pipeline(
        'feature-extraction',
        'Xenova/all-MiniLM-L6-v2'
      );
    }

    // Generate semantic embedding vector
    const output = await embeddingPipeline(text, {
      pooling: 'mean',
      normalize: true,
    });
    const embedding = Array.from(output.data);

    return NextResponse.json({ embedding });
  } catch (error: any) {
    console.error('Embedding generation failed:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
