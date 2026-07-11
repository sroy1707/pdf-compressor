'use client';

import React, { useState, useRef, useEffect } from 'react';
import { compressPdf, CompressionResult } from '@/utils/pdf-compressor';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [compressMode, setCompressMode] = useState<'auto' | 'low' | 'medium' | 'high' | 'custom'>('auto');
  const [scale, setScale] = useState<number>(1.0);
  const [quality, setQuality] = useState<number>(0.6);
  const [targetSizeInMB, setTargetSizeInMB] = useState<number>(1.5);
  
  // Compression state
  const [isCompressing, setIsCompressing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [progressPhase, setProgressPhase] = useState<string>('idle');
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // Drag and drop state
  const [dragActive, setDragActive] = useState<boolean>(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Helper to format bytes
  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type === 'application/pdf' || droppedFile.name.endsWith('.pdf')) {
        setFile(droppedFile);
        setResult(null);
        setError(null);
      } else {
        setError('Please drop a valid PDF document.');
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setResult(null);
      setError(null);
    }
  };

  const removeFile = () => {
    setFile(null);
    setResult(null);
    setError(null);
    setProgress(0);
    setProgressPhase('idle');
    setStatusMessage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCompress = async () => {
    if (!file) return;
    
    setIsCompressing(true);
    setError(null);
    setResult(null);
    setProgress(0);
    setProgressPhase('reading');
    setStatusMessage('Preparing document...');

    try {
      const compressionResult = await compressPdf(
        file,
        compressMode,
        { scale, quality },
        targetSizeInMB,
        (status) => {
          setProgress(status.progress);
          setStatusMessage(status.message);
          setProgressPhase(status.phase);
        }
      );
      setResult(compressionResult);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || 'An error occurred during PDF compression.');
      setProgressPhase('error');
    } finally {
      setIsCompressing(false);
    }
  };

  const triggerDownload = () => {
    if (!result) return;
    const url = URL.createObjectURL(result.pdfBlob);
    const a = document.createElement('a');
    a.href = url;
    // Append '-compressed' to the original filename
    const originalName = file ? file.name.substring(0, file.name.lastIndexOf('.')) : 'document';
    a.download = `${originalName}-compressed.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="brand-badge">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          1MB Compressor
        </div>
        <h1 className="app-title">Lighter PDFs, Instantly</h1>
        <p className="app-subtitle">
          Compress any PDF to under 1MB or customize resolution and quality parameters. All operations run securely inside your browser.
        </p>
      </header>

      <main className="dashboard-grid">
        {/* Left Side: Upload & Control */}
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h2 className="card-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>
            Upload & Options
          </h2>

          {!file ? (
            <div 
              className={`upload-zone ${dragActive ? 'dragging' : ''}`}
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
            >
              <div className="upload-icon-wrapper">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg>
              </div>
              <div className="upload-prompt">
                <span className="title">Select or drag & drop PDF here</span>
                <span className="subtext">Supports files up to 100MB</span>
              </div>
              <span className="upload-constraints">PDF Format Only</span>
              <input 
                type="file" 
                className="file-input" 
                accept=".pdf,application/pdf"
                onChange={handleFileChange}
                ref={fileInputRef}
              />
            </div>
          ) : (
            <div className="file-card">
              <div className="file-info">
                <div className="file-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <div className="file-details">
                  <span className="file-name">{file.name}</span>
                  <div className="file-meta">
                    <span>{formatBytes(file.size)}</span>
                  </div>
                </div>
              </div>
              {!isCompressing && (
                <button className="btn-remove" onClick={removeFile} title="Remove file">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
                </button>
              )}
            </div>
          )}

          {file && (
            <div className="settings-section">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Compression Mode</span>
                <div className="modes-grid">
                  <button 
                    className={`mode-btn ${compressMode === 'auto' ? 'active' : ''}`}
                    onClick={() => setCompressMode('auto')}
                    disabled={isCompressing}
                  >
                    <span className="mode-title">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                      Auto Target
                      <span className="mode-badge">Smart</span>
                    </span>
                    <span className="mode-desc">Iteratively searches settings to achieve your target size.</span>
                  </button>

                  <button 
                    className={`mode-btn ${compressMode === 'medium' ? 'active' : ''}`}
                    onClick={() => setCompressMode('medium')}
                    disabled={isCompressing}
                  >
                    <span className="mode-title">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                      Balanced
                    </span>
                    <span className="mode-desc">Default resolution and medium quality (saves ~50-70%).</span>
                  </button>

                  <button 
                    className={`mode-btn ${compressMode === 'high' ? 'active' : ''}`}
                    onClick={() => setCompressMode('high')}
                    disabled={isCompressing}
                  >
                    <span className="mode-title">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                      Max Size Cut
                    </span>
                    <span className="mode-desc">Low resolution and low quality (saves ~80-90%).</span>
                  </button>

                  <button 
                    className={`mode-btn ${compressMode === 'custom' ? 'active' : ''}`}
                    onClick={() => setCompressMode('custom')}
                    disabled={isCompressing}
                  >
                    <span className="mode-title">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
                      Custom
                    </span>
                    <span className="mode-desc">Manually configure scale and JPEG compression parameters.</span>
                  </button>
                </div>
              </div>

              {compressMode === 'auto' && (
                <div className="sliders-group" style={{ gap: '0.75rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div className="slider-label">
                      <span>Target PDF Size Limit</span>
                      <span className="slider-value" style={{ color: 'var(--secondary)' }}>{targetSizeInMB.toFixed(1)} MB</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                      {[1.0, 1.5, 2.0, 3.0].map((size) => (
                        <button
                          key={size}
                          type="button"
                          className="btn-reset"
                          style={{
                            flex: 1,
                            padding: '0.65rem 0',
                            textAlign: 'center',
                            justifyContent: 'center',
                            background: targetSizeInMB === size ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255,255,255,0.01)',
                            borderColor: targetSizeInMB === size ? 'var(--secondary)' : 'var(--border-color)',
                            color: targetSizeInMB === size ? 'var(--text-primary)' : 'var(--text-secondary)',
                            fontWeight: targetSizeInMB === size ? '700' : '500',
                            borderRadius: '8px',
                            boxShadow: targetSizeInMB === size ? '0 0 10px rgba(16, 185, 129, 0.1)' : 'none'
                          }}
                          onClick={() => setTargetSizeInMB(size)}
                          disabled={isCompressing}
                        >
                          {size.toFixed(1)}M
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {compressMode === 'custom' && (
                <div className="sliders-group">
                  <div className="slider-container">
                    <div className="slider-label">
                      <span>Resolution (Scale)</span>
                      <span className="slider-value">{Math.round(scale * 100)}%</span>
                    </div>
                    <input 
                      type="range" 
                      min="0.4" 
                      max="2.0" 
                      step="0.05"
                      value={scale} 
                      onChange={(e) => setScale(parseFloat(e.target.value))}
                      className="slider-input"
                      disabled={isCompressing}
                    />
                  </div>

                  <div className="slider-container">
                    <div className="slider-label">
                      <span>Image Quality (JPEG)</span>
                      <span className="slider-value">{Math.round(quality * 100)}%</span>
                    </div>
                    <input 
                      type="range" 
                      min="0.1" 
                      max="1.0" 
                      step="0.05"
                      value={quality} 
                      onChange={(e) => setQuality(parseFloat(e.target.value))}
                      className="slider-input"
                      disabled={isCompressing}
                    />
                  </div>
                </div>
              )}

              <button 
                className="btn-compress"
                onClick={handleCompress}
                disabled={isCompressing}
              >
                {isCompressing ? (
                  <>
                    <span className="spinner"></span>
                    Compressing...
                  </>
                ) : (
                  <>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>
                    Optimize PDF
                  </>
                )}
              </button>
            </div>
          )}
        </section>

        {/* Right Side: Progress / Results */}
        <section className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: '300px' }}>
          {progressPhase === 'idle' && !error && !result && (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: '1rem', opacity: 0.3 }}><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              <p style={{ fontSize: '0.95rem' }}>Upload a PDF to view compression progress and download compressed output.</p>
            </div>
          )}

          {error && (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', padding: '1rem' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: 'rgba(244, 63, 94, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              </div>
              <p style={{ color: 'var(--accent)', fontWeight: 600 }}>Compression Failed</p>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', maxWidth: '300px' }}>{error}</p>
            </div>
          )}

          {(isCompressing || progressPhase !== 'idle') && !error && !result && (
            <div className="progress-card">
              <div className="progress-header">
                <span className="progress-label">Optimizing...</span>
                <span className="progress-pct">{progress}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-bar" style={{ width: `${progress}%` }}></div>
              </div>
              <div className="progress-status">
                <span className="spinner"></span>
                <span>{statusMessage || 'Running compression pipeline...'}</span>
              </div>
            </div>
          )}

          {result && !error && (
            <div className="success-container">
              <div className="success-badge">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <span className="success-title">Successfully Compressed!</span>
                <span className="success-summary">
                  {compressMode === 'auto' && result.compressedSize > targetSizeInMB * 1024 * 1024 ? (
                    <span style={{ color: 'var(--accent)', fontWeight: 500 }}>
                      Unable to compress strictly under {targetSizeInMB}MB due to page density. Reached {formatBytes(result.compressedSize)}.
                    </span>
                  ) : (
                    <span>Your document is ready for download.</span>
                  )}
                </span>
              </div>

              <div className="stats-grid" style={{ width: '100%' }}>
                <div className="stat-box">
                  <span className="stat-label">Original</span>
                  <span className="stat-value">{formatBytes(result.originalSize)}</span>
                </div>
                <div className="stat-box highlight">
                  <span className="stat-label">Compressed</span>
                  <span className="stat-value">{formatBytes(result.compressedSize)}</span>
                </div>
              </div>

              <div className="stat-box" style={{ width: '100%', padding: '1rem', background: 'rgba(255,255,255,0.01)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  <span>Pages Processed:</span>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{result.totalPages}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                  <span>Scale Ratio Used:</span>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{Math.round(result.actualScale * 100)}%</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                  <span>JPEG Quality:</span>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{Math.round(result.actualQuality * 100)}%</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem' }}>
                  <span>Size Reduced By:</span>
                  <span style={{ fontWeight: 700, color: 'var(--secondary)' }}>{result.percentageSaved.toFixed(1)}%</span>
                </div>
              </div>

              <button className="btn-download" onClick={triggerDownload}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                Download Compressed PDF
              </button>

              <button className="btn-reset" onClick={removeFile}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
                Compress Another File
              </button>
            </div>
          )}
        </section>
      </main>

      <div className="info-alert">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        <div>
          <strong>Privacy and Technical Note:</strong> All compression is performed entirely client-side. No PDF documents are sent to external servers. Because compression rasterizes pages to optimize image streams, the compressed PDF will not have selectable text. If you require selectable text, consider balanced or custom presets with a high quality setting.
        </div>
      </div>

      <footer className="app-footer">
        <div>&copy; {new Date().getFullYear()} Antigravity Web Technologies. Privacy Guaranteed.</div>
      </footer>
    </div>
  );
}
