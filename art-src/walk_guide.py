"""Walk-cycle pose guides (8 cells, 4x2). Side: RED near leg/arm, BLUE far. Front: RED = leg on image left, BLUE = right.
Stance foot moves at constant speed, so the sprite speed is known: stride per cycle = 4*A."""
import math, subprocess
CW,CH=384,512; G=470
def legpos(p,A,lift):
    p%=1
    if p<0.5: return A-4*A*p, 0.0
    q=(p-0.5)*2; s=q*q*(3-2*q); return -A+2*A*s, lift*math.sin(math.pi*q)
def ik(hx,hy,fx,fy,l,sg=1):
    dx,dy=fx-hx,fy-hy; d=min(math.hypot(dx,dy),2*l-0.5); a=math.atan2(dy,dx); b=math.acos(d/(2*l))*sg
    return hx+l*math.cos(a-b),hy+l*math.sin(a-b)
R,B,O,C="#e03a3a","#3a6fe0","#f09020","#20b0c0"
def limb(col,cx,hip,ph,A,lift,l,g,sg=1,foot=30,w=30):
    fx,fy=legpos(ph,A,lift); ax,ay=cx+fx-6,g-16-fy; kx,ky=ik(cx,hip,ax,ay,l,sg); q=ph%1
    t=-0.3 if q<0.06 or q>0.93 else (0.6 if 0.5<=q<0.68 else 0)
    tx,ty=ax+foot*math.cos(t),ay+8+foot*math.sin(t)
    if t>0: tx,ty=ax+foot*math.cos(t),min(ay+8+foot*math.sin(t),g-9); 
    return f"stroke {col} fill none stroke-width {w} polyline {cx:.0f},{hip:.0f} {kx:.0f},{ky:.0f} {ax:.0f},{ay:.0f} stroke-width 18 line {ax-10:.0f},{ay+8:.0f} {tx:.0f},{ty:.0f}"
def sheet(name,cell):
    a=["magick","-size",f"{CW*4}x{CH*2}","xc:white"]
    for k in range(8):
        ox,oy=(k%4)*CW,(k//4)*CH
        a+=["-draw","stroke-linecap round stroke-linejoin round "+cell(k/8,ox+CW/2,oy+G)+f" stroke #222222 stroke-width 3 line {ox+10},{oy+G} {ox+CW-10},{oy+G}"]
    subprocess.run(a+[name],check=True)
def person(p,cx,g):
    hip=g-88+4*math.cos(4*math.pi*p)
    def arm(col,ph):
        s=math.cos(2*math.pi*ph)*0.5; sx,sy=cx,hip-110; ex,ey=sx-46*math.sin(s),sy+46*math.cos(s); wx,wy=ex+32*math.sin(0.5-s),ey+32*math.cos(0.5-s)
        return f"stroke {col} fill none stroke-width 22 polyline {sx:.0f},{sy:.0f} {ex:.0f},{ey:.0f} {wx:.0f},{wy:.0f}"
    L=lambda c,ph: limb(c,cx,hip,ph,46,26,41,g)
    return (arm(B,p+.5)+" "+L(B,p+.5)+f" stroke none fill #8a8a8a roundrectangle {cx-62:.0f},{hip-140:.0f} {cx+62:.0f},{hip+22:.0f} 40,40 ellipse {cx+8:.0f},{hip-235:.0f} 98,100 0,360 fill #ffffff ellipse {cx+72:.0f},{hip-240:.0f} 11,15 0,360 "
        +L(R,p)+f" stroke none fill #8a8a8a roundrectangle {cx-62:.0f},{hip-60:.0f} {cx+62:.0f},{hip+14:.0f} 20,20 "+arm(R,p))
def front(p,cx,g):
    sway=-5*math.cos(2*math.pi*(p-.25)); hip=g-88
    def leg(col,x,ph):
        fx,fy=legpos(ph,9,30); y=g-12+fx-fy-6
        return f"stroke {col} fill none stroke-width 36 line {x+sway:.0f},{hip:.0f} {x:.0f},{y-10:.0f} stroke none fill {col} ellipse {x:.0f},{y:.0f} 27,15 0,360"
    def arm(col,x,ph):
        s=math.cos(2*math.pi*ph)*14; return f"stroke {col} fill none stroke-width 22 line {x+sway:.0f},{hip-108:.0f} {x+(8 if x>cx else -8)+sway:.0f},{hip-38+s:.0f}"
    return (leg(R,cx-33,p)+" "+leg(B,cx+33,p+.5)+" "+arm(R,cx-74,p+.5)+" "+arm(B,cx+74,p)
      +f" stroke none fill #8a8a8a roundrectangle {cx-66+sway:.0f},{hip-140:.0f} {cx+66+sway:.0f},{hip+22:.0f} 40,40 ellipse {cx+sway:.0f},{hip-235:.0f} 98,100 0,360")
def quad(p,cx,g):
    bob=3*math.cos(4*math.pi*p); hip=g-92+bob; xf,xh=cx+62,cx-72
    L=lambda c,x,ph,sg: limb(c,x,hip,ph,34,24,43,g,sg,foot=20,w=32)
    return (L(B,xh,p+.5,1)+" "+L(C,xf,p+.75,1)+f" stroke none fill #8a8a8a ellipse {cx-8:.0f},{hip-52:.0f} 122,78 0,360 ellipse {cx+92:.0f},{hip-140:.0f} 68,64 0,360 fill #ffffff ellipse {cx+122:.0f},{hip-148:.0f} 9,12 0,360 "
      +L(R,xh,p,1)+" "+L(O,xf,p+.25,1))
sheet("g-person.png",person); sheet("g-front.png",front); sheet("g-quad.png",quad)
