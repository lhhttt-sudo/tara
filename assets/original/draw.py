"""Original Tara artwork; generate transparent WebP assets at authoring time."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).parent
SCALE = 2

def paper(size):
    im = Image.new("RGBA", (size[0]*SCALE, size[1]*SCALE))
    return im, ImageDraw.Draw(im)

def box(rect):
    return tuple(int(x*SCALE) for x in rect)

def line(draw, points, fill, width):
    draw.line([box(point) for point in points], fill=fill, width=width*SCALE, joint="curve")

def ellipse(draw, rect, fill):
    draw.ellipse(box(rect), fill=fill)

def poly(draw, points, fill):
    draw.polygon([box(point) for point in points], fill=fill)

def save(im, name):
    result = im.resize((im.width//SCALE, im.height//SCALE), Image.Resampling.LANCZOS)
    result.save(ROOT/(name+".webp"), format="WEBP", quality=91, method=6, exact=True)

im, d = paper((900,690))
navy="#141e4f"; gold="#f6ac52"; cream="#fff0bd"; amber="#c8613d"; pink="#f1c2bb"; cobalt="#123eb0"
ellipse(d,(206,584,735,675),"#19337b")
line(d,[(397,606),(333,409),(538,207)],navy,59)
line(d,[(397,606),(333,409),(538,207)],pink,40)
line(d,[(388,598),(326,409),(531,205)],"#ffe2cf",8)
for x,y in [(398,599),(333,408),(537,207)]:
    ellipse(d,(x-32,y-32,x+32,y+32),navy)
    ellipse(d,(x-23,y-23,x+23,y+23),gold)
    line(d,[(x-8,y-5),(x+8,y+5)],amber,4)
ellipse(d,(181,598,593,673),navy)
ellipse(d,(198,588,584,657),amber)
ellipse(d,(205,584,581,639),gold)
ellipse(d,(255,589,495,619),"#ffd47d")
ellipse(d,(443,145,790,368),navy)
ellipse(d,(455,145,781,352),amber)
ellipse(d,(457,148,773,344),gold)
poly(d,[(496,207),(564,151),(716,170),(781,237),(696,285),(574,270)],gold)
ellipse(d,(580,107,649,175),navy)
ellipse(d,(588,111,640,166),amber)
ellipse(d,(469,244,799,376),navy)
ellipse(d,(479,242,789,365),"#e48f58")
ellipse(d,(488,254,779,357),cream)
ellipse(d,(552,267,723,348),"#ffd07b")
ellipse(d,(590,268,689,329),"#fff4c6")
line(d,[(571,389),(547,428)],"#ffd783",12)
line(d,[(654,390),(653,446)],"#ffd783",12)
line(d,[(734,380),(757,423)],"#ffd783",12)
line(d,[(490,204),(522,185),(551,177)],"#ffe4a0",9)
save(im,"lamp")

im,d=paper((1060,529))
blue="#123fae"; sky="#b9d4f0"; field="#f4ce7e"; deeper="#082e96"; white="#fcf4e7"
d.rounded_rectangle(box((8,6,1052,522)),radius=24*SCALE,fill=blue)
d.rounded_rectangle(box((42,37,1018,489)),radius=4*SCALE,fill=sky)
ellipse(d,(720,70,929,279),field)
poly(d,[(43,388),(239,223),(384,303),(577,193),(829,343),(1020,219),(1020,489),(43,489)],"#7199d1")
poly(d,[(43,413),(238,368),(460,420),(647,315),(843,323),(1020,355),(1020,489),(43,489)],deeper)
line(d,[(575,486),(655,442),(617,414),(677,386),(794,381),(846,352)],field,20)
for x,y in [(882,292),(930,264),(973,210)]:
    ellipse(d,(x-5,y-5,x+5,y+5),white)
font=ImageFont.truetype("/System/Library/Fonts/Hiragino Sans GB.ttc",79*SCALE,index=1)
d.text(box((89,91)),"今日天气",font=font,fill="#102552")
d.text(box((89,183)),"适合出门",font=font,fill="#102552")
save(im,"weather")
