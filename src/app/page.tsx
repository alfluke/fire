"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { saveAs } from "file-saver";
import { Loader2, Download, FileText, Bot, Grid, ZoomIn, ZoomOut, Redo, Eraser } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";

import {
  EXAMPLE_ZPL, DPI_OPTIONS, UNIT_OPTIONS, DEFAULT_DPI, DEFAULT_WIDTH,
  DEFAULT_HEIGHT, DEFAULT_UNIT,
} from "@/lib/constants";
import { zplRender, type ZplRenderOutput } from "@/lib/zpl-renderer";
import { generatePdf } from "@/lib/pdf-generator";

const formSchema = z.object({
  zpl: z.string().min(1, "ZPL code cannot be empty."),
  dpi: z.number().int(),
  width: z.number().positive(),
  height: z.number().positive(),
  unit: z.enum(["in", "mm"]),
  orientation: z.enum(["0", "90"]),
});

type FormData = z.infer<typeof formSchema>;

export default function ZplPlayground() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [renderResult, setRenderResult] = useState<ZplRenderOutput | null>(null);
  const [zoom, setZoom] = useState(1);
  const [showGrid, setShowGrid] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { control, handleSubmit, getValues, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      zpl: EXAMPLE_ZPL,
      dpi: DEFAULT_DPI,
      width: DEFAULT_WIDTH,
      height: DEFAULT_HEIGHT,
      unit: DEFAULT_UNIT,
      orientation: "0",
    },
  });

  const zplValue = watch("zpl");

  useEffect(() => {
    if (errors.zpl) toast({ title: "Validation Error", description: errors.zpl.message, variant: "destructive" });
    if (errors.width) toast({ title: "Validation Error", description: "Width must be a positive number.", variant: "destructive" });
    if (errors.height) toast({ title: "Validation Error", description: "Height must be a positive number.", variant: "destructive" });
  }, [errors, toast]);

  const handleRender = useCallback(async (data: FormData) => {
    setIsLoading(true);
    setRenderResult(null);

    const renderTimeout = setTimeout(() => {
      setIsLoading(false);
      toast({
        title: "Render Timeout",
        description: "The rendering process took too long and was aborted.",
        variant: "destructive",
      });
    }, 10000); // 10 second timeout

    try {
      const widthIn = data.unit === "mm" ? data.width / 25.4 : data.width;
      const heightIn = data.unit === "mm" ? data.height / 25.4 : data.height;
      
      const result = await zplRender({
        zpl: data.zpl,
        dpi: data.dpi,
        media: { widthIn, heightIn },
        orientation: data.orientation as '0' | '90',
      });
      
      setRenderResult(result);
      if (result.logs.some(log => log.toLowerCase().includes("error") || log.toLowerCase().includes("warn"))) {
        toast({
          title: "Render Complete with Issues",
          description: "Check the logs panel for details.",
          variant: "default",
        });
      }
    } catch (error) {
      console.error("Render error:", error);
      toast({
        title: "Render Failed",
        description: error instanceof Error ? error.message : "An unknown error occurred.",
        variant: "destructive",
      });
    } finally {
      clearTimeout(renderTimeout);
      setIsLoading(false);
    }
  }, [toast]);

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        setValue("zpl", content);
        toast({ title: "File Loaded", description: `${file.name} loaded successfully.` });
      };
      reader.readAsText(file);
    }
    event.target.value = ''; // Reset file input
  };
  
  const handleDownload = async (format: 'png' | 'pdf') => {
    if (!renderResult?.imageDataUrl) {
      toast({ title: "Nothing to download", description: "Please render a label first.", variant: "destructive" });
      return;
    }

    if (format === 'png') {
      saveAs(renderResult.imageDataUrl, "label.png");
    } else {
      try {
        const { width, height, unit } = getValues();
        const widthIn = unit === 'mm' ? width / 25.4 : width;
        const heightIn = unit === 'mm' ? height / 25.4 : height;
        
        const pdfBytes = await generatePdf({
            imageDataUrl: renderResult.imageDataUrl,
            widthIn: renderResult.orientation === '90' ? heightIn : widthIn,
            heightIn: renderResult.orientation === '90' ? widthIn : heightIn,
        });
        const blob = new Blob([pdfBytes], { type: "application/pdf" });
        saveAs(blob, "label.pdf");
      } catch (error) {
        toast({ title: "PDF Generation Failed", description: "Could not generate PDF file.", variant: "destructive" });
        console.error(error);
      }
    }
  };

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !renderResult?.imageDataUrl) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    const img = new Image();
    img.onload = () => {
      const { widthPx, heightPx, dpi } = renderResult;
      canvas.width = widthPx;
      canvas.height = heightPx;
      ctx.clearRect(0, 0, widthPx, heightPx);
      ctx.fillStyle = "white";
      ctx.fillRect(0,0,widthPx, heightPx);
      ctx.drawImage(img, 0, 0);

      if (showGrid) {
        ctx.strokeStyle = "rgba(0, 0, 0, 0.1)";
        ctx.lineWidth = 1;
        const gridSize = dpi; // 1 inch grid

        for (let x = gridSize; x < widthPx; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, heightPx);
            ctx.stroke();
        }
        for (let y = gridSize; y < heightPx; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(widthPx, y);
            ctx.stroke();
        }
      }
    };
    img.src = renderResult.imageDataUrl;
  }, [renderResult, showGrid]);
  
  const { width: currentWidth, height: currentHeight, unit: currentUnit, dpi: currentDpi } = getValues();
  const physicalWidth = currentUnit === 'mm' ? currentWidth.toFixed(1) : currentWidth.toFixed(2);
  const physicalHeight = currentUnit === 'mm' ? currentHeight.toFixed(1) : currentHeight.toFixed(2);

  return (
    <TooltipProvider>
      <div className="container mx-auto p-4 md:p-8 h-full">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
          {/* Controls Panel */}
          <Card className="lg:col-span-1 flex flex-col">
            <CardHeader>
              <CardTitle>ZPL Controls</CardTitle>
              <CardDescription>Configure and render your ZPL label.</CardDescription>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col gap-4">
              <form onSubmit={handleSubmit(handleRender)} className="flex flex-col gap-6 flex-1">
                <Tabs defaultValue="zpl" className="flex-1 flex flex-col">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="zpl">ZPL Code</TabsTrigger>
                    <TabsTrigger value="logs">Logs</TabsTrigger>
                  </TabsList>
                  <TabsContent value="zpl" className="flex-1 flex flex-col relative">
                     <Controller
                      name="zpl"
                      control={control}
                      render={({ field }) => (
                        <Textarea
                          {...field}
                          placeholder="Enter ZPL code here..."
                          className="flex-1 font-mono text-xs resize-none"
                          aria-label="ZPL Code Input"
                        />
                      )}
                    />
                    <div className="absolute bottom-2 right-2 flex gap-1">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button type="button" size="icon" variant="ghost" onClick={() => fileInputRef.current?.click()}><FileText className="h-4 w-4"/></Button>
                            </TooltipTrigger>
                            <TooltipContent><p>Upload .zpl file</p></TooltipContent>
                        </Tooltip>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button type="button" size="icon" variant="ghost" onClick={() => setValue("zpl", EXAMPLE_ZPL)}><Bot className="h-4 w-4"/></Button>
                            </TooltipTrigger>
                            <TooltipContent><p>Load Example</p></TooltipContent>
                        </Tooltip>
                         <Tooltip>
                            <TooltipTrigger asChild>
                               <Button type="button" size="icon" variant="ghost" onClick={() => setValue("zpl", "")}><Eraser className="h-4 w-4"/></Button>
                            </TooltipTrigger>
                            <TooltipContent><p>Clear</p></TooltipContent>
                        </Tooltip>
                    </div>
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileUpload}
                        accept=".zpl,.txt"
                        className="hidden"
                      />
                  </TabsContent>
                  <TabsContent value="logs" className="flex-1">
                     <Card className="h-full">
                        <CardContent className="p-0 h-full">
                            <ScrollArea className="h-full w-full rounded-md border p-4 font-mono text-xs">
                                {renderResult?.logs && renderResult.logs.length > 0 ? (
                                    renderResult.logs.map((log, index) => <p key={index} className={log.toLowerCase().includes("error") ? 'text-destructive' : log.toLowerCase().includes('warn') ? 'text-amber-600' : ''}>{log}</p>)
                                ) : (
                                    <p className="text-muted-foreground">No logs yet. Click Render to see output.</p>
                                )}
                            </ScrollArea>
                        </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="dpi">DPI</Label>
                    <Controller
                        name="dpi"
                        control={control}
                        render={({ field }) => (
                            <Select onValueChange={(v) => field.onChange(parseInt(v))} value={String(field.value)}>
                                <SelectTrigger id="dpi"><SelectValue/></SelectTrigger>
                                <SelectContent>
                                    {DPI_OPTIONS.map(d => <SelectItem key={d} value={String(d)}>{d} dpi</SelectItem>)}
                                </SelectContent>
                            </Select>
                        )}
                    />
                  </div>
                  <div>
                    <Label htmlFor="orientation">Orientation</Label>
                    <Controller
                        name="orientation"
                        control={control}
                        render={({ field }) => (
                            <Select onValueChange={field.onChange} value={field.value}>
                                <SelectTrigger id="orientation"><SelectValue/></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="0">Normal (0°)</SelectItem>
                                    <SelectItem value="90">Rotated (90°)</SelectItem>
                                </SelectContent>
                            </Select>
                        )}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-end">
                    <div className="md:col-span-1">
                        <Label htmlFor="width">Width</Label>
                        <Controller name="width" control={control} render={({ field }) => <Input id="width" type="number" step="0.1" {...field} onChange={e => field.onChange(parseFloat(e.target.value))}/>} />
                    </div>
                    <div className="md:col-span-1">
                        <Label htmlFor="height">Height</Label>
                        <Controller name="height" control={control} render={({ field }) => <Input id="height" type="number" step="0.1" {...field} onChange={e => field.onChange(parseFloat(e.target.value))}/>} />
                    </div>
                     <div className="md:col-span-1">
                        <Controller
                            name="unit"
                            control={control}
                            render={({ field }) => (
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <SelectTrigger><SelectValue/></SelectTrigger>
                                    <SelectContent>
                                        {UNIT_OPTIONS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 mt-auto pt-4">
                  <Button type="submit" className="w-full" disabled={isLoading || !zplValue}>
                    {isLoading ? <Loader2 className="animate-spin mr-2" /> : <Redo className="mr-2 h-4 w-4"/>}
                    Render
                  </Button>
                  <Button type="button" variant="secondary" className="w-full" onClick={() => handleDownload('png')} disabled={!renderResult}>
                    <Download className="mr-2 h-4 w-4" /> PNG
                  </Button>
                  <Button type="button" variant="secondary" className="w-full" onClick={() => handleDownload('pdf')} disabled={!renderResult}>
                    <Download className="mr-2 h-4 w-4" /> PDF
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Preview Panel */}
          <Card className="lg:col-span-2 flex flex-col">
            <CardHeader>
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle>Preview</CardTitle>
                  <CardDescription>
                    {renderResult ? `Rendered: ${renderResult.widthPx} x ${renderResult.heightPx} px | ${physicalWidth} x ${physicalHeight} ${currentUnit} @ ${currentDpi}dpi` : "Your rendered label will appear here."}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Grid className="h-4 w-4 text-muted-foreground"/>
                    <Switch checked={showGrid} onCheckedChange={setShowGrid} aria-label="Toggle Grid"/>
                  </div>
                  <div className="flex items-center gap-2 w-40">
                    <ZoomOut className="h-4 w-4 text-muted-foreground" />
                    <Slider value={[zoom]} onValueChange={(v) => setZoom(v[0])} min={0.1} max={3} step={0.1} />
                    <ZoomIn className="h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="flex-1 bg-muted/50 rounded-b-lg overflow-auto flex items-center justify-center p-4">
                {renderResult?.imageDataUrl ? (
                    <canvas 
                        ref={canvasRef}
                        style={{ width: `${renderResult.widthPx * zoom}px`, height: `${renderResult.heightPx * zoom}px`, imageRendering: 'pixelated' }}
                        className="transition-transform duration-200 ease-in-out shadow-lg"
                    />
                ) : (
                    <div className="text-center text-muted-foreground">
                        <p>Click "Render" to preview your label.</p>
                    </div>
                )}
            </CardContent>
          </Card>
        </div>
      </div>
    </TooltipProvider>
  );
}
