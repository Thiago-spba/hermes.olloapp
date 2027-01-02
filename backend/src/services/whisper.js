import dotenv from 'dotenv'
dotenv.config()

export const MODELOS_WHISPER = ['whisper-large-v3-turbo', 'whisper-large-v3']

export const audioExtensionForMime = (mimeType = '') => {
  const mime = String(mimeType).toLowerCase()
  if (mime.includes('wav') || mime.includes('wave')) return 'wav'
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a'
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('flac')) return 'flac'
  return 'webm'
}

const erroComCodigo = (codigo, status, mensagem) => {
  const erro = new Error(mensagem)
  erro.code = codigo
  erro.status = status
  return erro
}

// WAV PCM16 gerado pelo frontend: se o pico for praticamente zero, a
// gravacao saiu muda (microfone disputado no celular) e nao adianta
// gastar cota do Whisper nem devolver texto vazio como se fosse fala.
export const wavSilencioso = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 44) return false
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return false
  let offset = 12
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4)
    const tamanho = buffer.readUInt32LE(offset + 4)
    const inicio = offset + 8
    if (id === 'data') {
      const fim = Math.min(buffer.length, inicio + tamanho)
      let pico = 0
      for (let i = inicio; i + 1 < fim; i += 2) {
        const amostra = Math.abs(buffer.readInt16LE(i)) / 32768
        if (amostra > pico) pico = amostra
        if (pico >= 0.002) return false
      }
      return true
    }
    offset = inicio + tamanho + (tamanho % 2)
  }
  return false
}

const transcreverComModelo = async ({ audioBuffer, mimeType, modelo, apiKey, fetchImpl }) => {
  const boundary = '----FormBoundary' + Math.random().toString(36).slice(2)
  const filename = `audio.${audioExtensionForMime(mimeType)}`
  const preamble = Buffer.from(
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
    `Content-Type: ${String(mimeType).split(';')[0]}\r\n\r\n`
  )
  const modelPart = Buffer.from(
    `\r\n--${boundary}\r\n` +
    `Content-Disposition: form-data; name="model"\r\n\r\n` +
    modelo +
    `\r\n--${boundary}\r\n` +
    `Content-Disposition: form-data; name="language"\r\n\r\npt` +
    `\r\n--${boundary}\r\n` +
    `Content-Disposition: form-data; name="response_format"\r\n\r\njson` +
    `\r\n--${boundary}--\r\n`
  )
  const body = Buffer.concat([preamble, audioBuffer, modelPart])
  let response
  try {
    response = await fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': body.length.toString()
      },
      body,
      signal: AbortSignal.timeout(60000)
    })
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError')
      throw erroComCodigo('TEMPO_LIMITE', 504, 'Tempo limite excedido na transcricao.')
    throw erroComCodigo('REDE', 502, 'Falha de rede na transcricao.')
  }
  if (!response.ok) {
    // Nao repassa o corpo do provedor: pode conter detalhe interno.
    const codigo = response.status === 429 ? 'LIMITE' : response.status >= 500 ? 'PROVEDOR' : 'FORMATO'
    throw erroComCodigo(codigo, response.status, `Whisper Groq erro ${response.status}`)
  }
  const data = await response.json().catch(() => ({}))
  return typeof data.text === 'string' ? data.text.trim() : ''
}

export const transcribeAudio = async (audioBase64, mimeType = 'audio/webm', deps = {}) => {
  const apiKey = deps.apiKey ?? process.env.GROQ_API_KEY
  if (!apiKey) throw erroComCodigo('SEM_CHAVE', 503, 'Transcricao nao configurada no servidor.')
  const audioBuffer = Buffer.from(String(audioBase64 || ''), 'base64')
  if (audioBuffer.length < 1000)
    throw erroComCodigo('AUDIO_VAZIO', 400, 'Audio vazio ou muito curto.')
  if (wavSilencioso(audioBuffer))
    throw erroComCodigo('SEM_FALA', 422, 'Nao foi detectada fala no audio.')

  const fetchImpl = deps.fetchImpl || fetch
  let ultimoErro = null
  for (const modelo of MODELOS_WHISPER) {
    try {
      const texto = await transcreverComModelo({ audioBuffer, mimeType, modelo, apiKey, fetchImpl })
      if (texto) return texto
      ultimoErro = erroComCodigo('SEM_FALA', 422, 'Nao foi possivel transcrever o audio.')
    } catch (error) {
      ultimoErro = error
      // Formato recusado nao melhora trocando de modelo; limite, provedor,
      // rede e tempo limite merecem a segunda tentativa.
      if (error.code === 'FORMATO') break
    }
  }
  throw ultimoErro || erroComCodigo('PROVEDOR', 502, 'Transcricao indisponivel.')
}

export const checkWhisperHealth = async () => Boolean(process.env.GROQ_API_KEY)
